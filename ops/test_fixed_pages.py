"""Check fixed-page descriptions and HTML escaping."""
from html.parser import HTMLParser
import json
import struct
from pathlib import Path
import tempfile
import unittest
from fixed_pages import analytics_page, fixed_home, fixed_pages, fixed_game_script, fixed_game_chunks, ISOLATED_GAMES, NON_DAILY_GAMES, DAILY_DATA_GAMES, OTHER_DAILY_GAMES, social_images


class Parser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta = None
        self.headings = []
        self.in_heading = False
    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == 'meta' and values.get('name') == 'description': self.meta = values.get('content')
        if tag == 'h1': self.in_heading = True
    def handle_endtag(self, tag):
        if tag == 'h1': self.in_heading = False
    def handle_data(self, data):
        if self.in_heading: self.headings.append(data)


class FixedPageTest(unittest.TestCase):
    def test_fixed_pages_select_only_their_isolated_model(self):
        site = Path(__file__).resolve().parents[1] / 'site'
        pages = fixed_pages(site, 'a' * 40)
        for name, page in pages.items():
            game = name[5:-5]
            script = (f'game-{game}.js' if game in (*ISOLATED_GAMES, *DAILY_DATA_GAMES, *OTHER_DAILY_GAMES, 'slide') else
                      'game-non-daily.js' if game in NON_DAILY_GAMES else
                      'game-no-shift.js')
            self.assertIn(f'/{script}'.encode(), page)
            self.assertIn((f'/{script}" defer></script><script src="/kg-releases/' + 'a' * 40 + '/game-storage.js').encode(), page)
            self.assertIn(f'/{script[:-3]}-tail.js'.encode(), page)
            self.assertIn(f'/{script[:-3]}-data.js'.encode(), page)
            self.assertIn(b'/game-common.js', page)
            self.assertIn(b'/game-shared.js', page)
            tags = [script, 'game-storage.js', f'{script[:-3]}-data.js', 'game-common.js',
                    f'{script[:-3]}-tail.js', 'game-shared.js']
            positions = [page.index(f'/{tag}" defer></script>'.encode()) for tag in tags]
            self.assertEqual(positions, sorted(positions))
            if name == 'play-swap.html':
                self.assertIn(b'/swap-five.js', page)
            else:
                self.assertNotIn(b'/swap-five.js', page)
        for selected in (None, *ISOLATED_GAMES, *DAILY_DATA_GAMES, *OTHER_DAILY_GAMES, 'slide', 'non-daily', 'daily'):
            script = fixed_game_script(site, selected)
            first, storage, data, common, tail, shared = fixed_game_chunks(site, selected)
            self.assertEqual(first + storage + data + common + tail + shared, script)
            self.assertEqual(storage, fixed_game_chunks(site)[1])
            self.assertEqual(common, fixed_game_chunks(site)[3])
            self.assertEqual(shared, fixed_game_chunks(site)[5])
            for game in ISOLATED_GAMES:
                marker = f'const {game}Five='.encode()
                self.assertIn(marker + (b'(()=>{' if game == selected else b'null;'), script)
            for name in ('gardenLevels', 'sumLevels', 'pathLevels'):
                self.assertIn(f'{name}='.encode() + (b'{' if selected is None or name == f'{selected}Levels' else b'null'), script)
            if selected in ('non-daily', 'slide') or selected in ISOLATED_GAMES:
                self.assertIn(b'const sortTrialBoards=null;', script)
                self.assertIn(b'const lightsBoards=null;', script)
                self.assertIn(b'const slideCandidates=' + (b'{' if selected == 'slide' else b'null;'), script)
                for name in ('circuitRecoveryModules', 'lightsRecoveryModules', 'gardenRecoveryModules',
                             'pathRecoveryModules', 'recoveryModules', 'sortRecoveryModules'):
                    self.assertIn(f'const {name}=null;'.encode(), script)
            else:
                daily = selected in (*DAILY_DATA_GAMES, *OTHER_DAILY_GAMES)
                self.assertIn((b'let sortTrialBoards=' if daily else b'const sortTrialBoards=') + (b'null;' if daily and selected != 'sort' else b'{'), script)
                self.assertIn(b'const lightsBoards=' + (b'null;' if daily and selected != 'lights' else b'{'), script)
                self.assertIn(b'const slideCandidates=' + (b'null;' if daily else b'{'), script)
            if selected in ('swap', 'balance'):
                self.assertIn(b'let recoveryModules=null;', script)
            elif selected in (*DAILY_DATA_GAMES, 'circuit', 'lights', 'sort'):
                self.assertIn(b'const recoveryModules = ', script)
            self.assertLess(len(script), (site / 'game.js').stat().st_size - 20000)

    def test_analytics_is_opt_in_and_validated_on_all_game_entries(self):
        site = Path(__file__).resolve().parents[1] / 'site'
        release = 'a' * 40
        measurement_id = 'G-' + '1' * 10
        plain_pages = fixed_pages(site, release)
        self.assertNotIn('googletagmanager.com', fixed_home(site, release, plain_pages).decode())
        self.assertTrue(all(b'googletagmanager.com' not in page for page in plain_pages.values()))
        pages = fixed_pages(site, release, measurement_id)
        entries = [*pages.values(), fixed_home(site, release, pages, measurement_id),
                   analytics_page((site / 'game.html').read_text(encoding='utf-8'), measurement_id).encode()]
        for entry in entries:
            self.assertEqual(entry.count(b'googletagmanager.com/gtag/js'), 1)
            self.assertIn(measurement_id.encode(), entry)
        for invalid in ['G-', 'G-abc', 'G-ABC"</script>', ' G-ABC']:
            with self.assertRaises(ValueError):
                analytics_page('<head></head>', invalid)

    def test_timing_guide_is_static_and_isolated(self):
        site = Path(__file__).resolve().parents[1] / 'site'
        pages = fixed_pages(site, 'a' * 40)
        timing = pages['play-timing.html'].decode('utf-8')
        self.assertIn('<section id="timing-guide" class="game-guide">', timing)
        self.assertIn('隣同士の合計', timing)
        self.assertNotIn('id="recall-guide"', timing)
        self.assertNotIn('id="timing-guide"', pages['play-recall.html'].decode('utf-8'))

    def test_order_and_dodge_guides_are_static_and_isolated(self):
        site = Path(__file__).resolve().parents[1] / 'site'
        pages = fixed_pages(site, 'a' * 40)
        for game, other in [('order', 'dodge'), ('dodge', 'order')]:
            page = pages[f'play-{game}.html'].decode('utf-8')
            self.assertIn(f'<section id="{game}-guide" class="game-guide">', page)
            self.assertNotIn(f'id="{other}-guide"', page)
            self.assertEqual(page.split(f'id="{game}-guide"', 1)[1].split('</section>', 1)[0].count('<li>'), 5)

    def test_catalog_values_are_escaped_and_round_trip(self):
        with tempfile.TemporaryDirectory() as temp:
            site = Path(temp)
            metadata = {'title': '題名 & <試験> "記号"', 'instructions': '押す & <戻る> "順番"'}
            (site / 'catalog.js').write_text('const gameCatalog = ' + json.dumps({'test':metadata}, ensure_ascii=False) + ';', encoding='utf-8')
            template = (Path(__file__).resolve().parents[1] / 'site' / 'game.html').read_text(encoding='utf-8')
            (site / 'game.html').write_text(template, encoding='utf-8')
            page = fixed_pages(site, 'a' * 40)['play-test.html'].decode('utf-8')
            parser = Parser(); parser.feed(page)
            self.assertEqual(parser.meta, metadata['instructions'] + ' 無料でブラウザから遊べます。')
            self.assertEqual(''.join(parser.headings), metadata['title'])
            self.assertNotIn('<試験>', page)

    def test_social_metadata_and_images_for_every_page(self):
        site = Path(__file__).resolve().parents[1] / 'site'
        release = 'a' * 40
        pages = fixed_pages(site, release)
        images = social_images([name[5:-5] for name in pages])
        self.assertEqual(len(pages), 20)
        self.assertEqual(len(images), 21)
        self.assertEqual(len(set(images.values())), 21)
        for name, data in images.items():
            self.assertEqual(data[:8], b'\x89PNG\r\n\x1a\n')
            self.assertEqual(struct.unpack('!II', data[16:24]), (1200, 630))
        for name, data in pages.items():
            game = name[5:-5]
            page = data.decode('utf-8')
            self.assertIn(f'/kg-releases/{release}/og-{game}.png', page)
            self.assertIn('property="og:title"', page)
            self.assertIn('property="og:description"', page)
            self.assertIn('property="og:image:width" content="1200"', page)
            self.assertIn('property="og:image:height" content="630"', page)
            self.assertIn('property="og:image:alt"', page)
            self.assertIn('name="twitter:card" content="summary_large_image"', page)
            scripts = __import__('re').findall(r'<script type="application/ld\+json">(.*?)</script>', page)
            structured = [json.loads(script) for script in scripts]
            self.assertEqual([item['@type'] for item in structured], ['VideoGame', 'BreadcrumbList'])
            self.assertEqual(structured[0]['url'], f'https://game.kihamda.net/{name}')
        home = fixed_home(site, release, pages).decode('utf-8')
        self.assertIn(f'/kg-releases/{release}/og-home.png', home)

    def test_social_title_follows_catalog_and_rejects_missing_glyphs(self):
        site = Path(__file__).resolve().parents[1] / 'site'
        original = (site / 'catalog.js').read_text(encoding='utf-8')
        with tempfile.TemporaryDirectory() as temp:
            catalog_site = Path(temp)
            (catalog_site / 'catalog.js').write_text(original, encoding='utf-8')
            first = social_images(['three'], catalog_site)['og-three.png']
            (catalog_site / 'catalog.js').write_text(original.replace('3つならべ', 'かくれた数', 1), encoding='utf-8')
            self.assertNotEqual(first, social_images(['three'], catalog_site)['og-three.png'])
            (catalog_site / 'catalog.js').write_text(original.replace('3つならべ', '🦄', 1), encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'OG title glyphs missing'):
                social_images(['three'], catalog_site)

if __name__ == '__main__': unittest.main()
