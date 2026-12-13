"""Build fixed game pages from the shared catalog and versioned assets."""
import html
import base64
import json
import re
import struct
import zlib
from pathlib import Path

BASE_URL = 'https://game.kihamda.net/'


def analytics_page(page, measurement_id=''):
    """Add the Google tag only when an explicitly configured ID is valid."""
    if not measurement_id:
        return page
    if not re.fullmatch(r'G-[A-Z0-9]+', measurement_id):
        raise ValueError('Invalid GA4 measurement ID')
    tag = (f'<script async src="https://www.googletagmanager.com/gtag/js?id={measurement_id}"></script>'
           '<script>window.dataLayer=window.dataLayer||[];'
           'function gtag(){dataLayer.push(arguments)}'
           f"gtag('js',new Date());gtag('config','{measurement_id}');</script>")
    return page.replace('</head>', tag + '</head>')


def read_catalog(site):
    catalog_js = (site / 'catalog.js').read_text(encoding='utf-8').strip()
    prefix = 'const gameCatalog = '
    if not catalog_js.startswith(prefix) or not catalog_js.endswith(';'):
        raise ValueError('Invalid game catalog')
    return json.loads(catalog_js[len(prefix):-1])


def social_images(games, site=Path('site')):
    """Generate deterministic, self-contained PNG cards without external dependencies."""
    images = {}
    catalog = read_catalog(site)
    glyphs = {char: base64.b64decode(mask) for char, mask in
              json.loads((Path(__file__).parent / 'og-glyphs.json').read_text(encoding='utf-8')).items()}
    font = {
        'A':'01110100011000111111100011000110001','B':'11110100011000111110100011000111110',
        'C':'01111100001000010000100001000001111','D':'11110100011000110001100011000111110',
        'E':'11111100001000011110100001000011111','F':'11111100001000011110100001000010000',
        'G':'01111100001000010111100011000101111','H':'10001100011000111111100011000110001',
        'I':'11111001000010000100001000010011111','J':'00111000100001000010100101001001100',
        'K':'10001100101010011000101001001010001','L':'10000100001000010000100001000011111',
        'M':'10001110111010110101100011000110001','N':'10001110011010110011100011000110001',
        'O':'01110100011000110001100011000101110','P':'11110100011000111110100001000010000',
        'Q':'01110100011000110001101011001001101','R':'11110100011000111110101001001010001',
        'S':'01111100001000001110000010000111110','T':'11111001000010000100001000010000100',
        'U':'10001100011000110001100011000101110','V':'10001100011000110001100010101000100',
        'W':'10001100011000110101101011101110001','X':'10001100010101000100010101000110001',
        'Y':'10001100010101000100001000010000100','Z':'11111000010001000100010001000011111',
        '0':'01110100011001110101110011000101110','1':'00100011000010000100001000010001110',
        '2':'01110100010000100010001000100011111','3':'11110000010000101110000010000111110',
        '4':'00010001100101010010111110001000010','5':'11111100001000011110000010000111110',
        '6':'01110100001000011110100011000101110','7':'11111000010001000100010000100001000',
        '8':'01110100011000101110100011000101110','9':'01110100011000101111000010000101110',
        '?':'01110100010000100010001000000000100',' ':'00000000000000000000000000000000000',
    }
    for game in ['home', *games]:
        width, height = 1200, 630
        background = bytes((31, 40, 64))
        pixels = bytearray(background * width * height)

        def rectangle(x, y, w, h, color):
            line = bytes(color) * w
            for row in range(y, y + h):
                start = (row * width + x) * 3
                pixels[start:start + len(line)] = line

        ink, cream, accent = (31, 40, 64), (255, 249, 235), (255, 196, 92)
        teal, coral, purple = (98, 192, 174), (238, 126, 112), (163, 145, 209)

        def text(x, y, value, scale, color):
            for char in value:
                glyph = font[char]
                for row in range(7):
                    for col in range(5):
                        if glyph[row * 5 + col] == '1':
                            rectangle(x + col * scale, y + row * scale, scale, scale, color)
                x += 6 * scale

        def title_text(value):
            # Fit the full catalog title in the left column, retaining antialiasing.
            missing = set(value) - glyphs.keys()
            if missing:
                raise ValueError(f'OG title glyphs missing: {sorted(missing)}')
            scale = min(1.0, 500 / (48 * len(value)))
            cell_width, cell_height = int(48 * scale), int(60 * scale)
            for index, char in enumerate(value):
                mask = glyphs[char]
                for dy in range(cell_height):
                    for dx in range(cell_width):
                        alpha = mask[int(dy / scale) * 48 + int(dx / scale)]
                        if alpha:
                            pos = ((370 + dy) * width + 100 + index * cell_width + dx) * 3
                            for channel in range(3):
                                pixels[pos + channel] = (ink[channel] * alpha + pixels[pos + channel] * (255 - alpha)) // 255

        def tile(x, y, label, color=cream):
            rectangle(x, y, 94, 94, color)
            if label:
                text(x + 27, y + 19, label, 8, ink)

        def circle(cx, cy, radius, color):
            for dy in range(-radius, radius + 1):
                half = int((radius * radius - dy * dy) ** .5)
                rectangle(cx - half, cy + dy, 2 * half + 1, 1, color)

        rectangle(55, 62, 1090, 506, cream)
        rectangle(55, 62, 1090, 18, accent)
        text(100, 132, 'KIHAMDA', 7, ink)
        text(100, 202, 'GAMES', 7, ink)
        if game == 'home':
            text(100, 370, 'HOME', 8, ink)
        else:
            title_text(catalog[game]['title'])
        rectangle(100, 454, 270, 10, coral)

        # Compact pictograms echo each game's board or core action.
        boards = {
            'home': ('1', '2', '3', 'O', 'X', 'O', '3', '2', '1'),
            'three': ('O', 'X', 'O', 'X', 'O', '', '', 'X', 'O'),
            'number': ('1', '0', '0', '', '?', '', '5', '0', '?'),
            'mirror': ('X', '', 'X', 'X', 'X', 'X', '', 'X', ''),
            'series': ('2', '4', '6', '', '8', '', '', '?', ''),
            'shift': ('2', '3', '1', '4', '5', '6', '7', '8', '9'),
            'swap': ('3', '1', '2', '4', '6', '5', '7', '8', '9'),
            'balance': ('', '1', '', '2', '', '3', '', '4', ''),
            'code': ('O', 'X', 'O', '?', '?', '?', '', '', ''),
            'recall': ('O', 'X', 'O', '', '', '', 'O', 'X', 'O'),
            'timing': ('', '5', '', '', '0', '', '', '0', ''),
            'circuit': ('L', 'T', 'L', 'T', 'L', 'T', 'L', 'T', 'L'),
            'lights': ('', 'O', '', 'O', 'O', 'O', '', 'O', ''),
            'memory': ('?', '?', '?', '?', 'O', '?', '?', 'O', '?'),
            'order': ('1', '2', '3', '4', '5', '6', '7', '8', '9'),
            'dodge': ('X', '', 'X', '', 'X', '', '', 'A', ''),
            'sum': ('3', '4', '5', '', '1', '2', '', '', '9'),
            'slide': ('1', '2', '3', '4', '5', '6', '7', '8', ''),
            'path': ('1', '2', '3', 'O', 'O', 'O', 'O', 'O', 'O'),
            'sort': ('O', 'X', '', 'O', 'X', '', 'O', 'X', ''),
            'garden': ('O', '', 'O', '', 'O', '', 'O', '', 'O'),
        }
        if game == 'sort':
            for col, colors in enumerate(((coral, teal, coral), (teal, coral, teal), ())):
                x = 650 + col * 112
                rectangle(x, 146, 94, 318, ink)
                rectangle(x + 7, 146, 80, 311, cream)
                for row, color in enumerate(colors):
                    circle(x + 47, 407 - row * 82, 32, color)
        else:
            board = boards.get(game, boards['home'])
            if game == 'circuit':
                for x, y, w, h in ((744, 296, 18, 18), (856, 296, 18, 18),
                                    (688, 240, 18, 18), (912, 240, 18, 18)):
                    rectangle(x, y, w, h, ink)
            circuit_paths = {
                0: ((0, 38, 56, 18), (38, 38, 18, 56)),
                2: ((38, 38, 56, 18), (38, 38, 18, 56)),
                3: ((38, 0, 18, 56), (38, 38, 56, 18)),
                4: ((0, 38, 94, 18),),
                5: ((0, 38, 56, 18), (38, 0, 18, 56)),
            }
            for index, label in enumerate(board):
                x, y = 650 + index % 3 * 112, 146 + index // 3 * 112
                color = (teal, coral, purple)[index % 3] if label else (232, 229, 218)
                if game == 'garden' and label:
                    tile(x, y, '', teal)
                    for dx, dy in ((0, -17), (17, 0), (0, 17), (-17, 0)):
                        circle(x + 47 + dx, y + 47 + dy, 15, cream)
                    circle(x + 47, y + 47, 10, accent)
                elif game == 'circuit':
                    tile(x, y, '', teal if index in circuit_paths else (232, 229, 218))
                    # Connected route from the left edge to the right edge.
                    for dx, dy, w, h in circuit_paths.get(index, ()):
                        rectangle(x + dx, y + dy, w, h, ink)
                else:
                    tile(x, y, label, color)
        raw = b''.join(b'\0' + pixels[y * width * 3:(y + 1) * width * 3] for y in range(height))

        def chunk(kind, data):
            return struct.pack('!I', len(data)) + kind + data + struct.pack('!I', zlib.crc32(kind + data))

        images[f'og-{game}.png'] = (b'\x89PNG\r\n\x1a\n'
            + chunk(b'IHDR', struct.pack('!IIBBBBB', width, height, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))
    return images


def json_ld(data):
    # Escaping '<' prevents catalog text from closing the script element.
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False).replace('<', '\\u003c') + '</script>'


ISOLATED_GAMES = ('three', 'number', 'mirror', 'series', 'shift')
NON_DAILY_GAMES = ('code', 'recall', 'timing', 'memory', 'order', 'dodge', 'slide')
DAILY_DATA_GAMES = ('garden', 'sum', 'path')
OTHER_DAILY_GAMES = ('swap', 'balance', 'circuit', 'lights', 'sort')
RECOVERY_GAMES = ('circuit', 'lights', 'garden', 'path', 'sort')


def recovery_bundle(site):
    source = (site / 'game.js').read_text(encoding='utf-8')
    parts = []
    for game in RECOVERY_GAMES:
        marker = f'const {game}RecoveryModules='
        if source.count(marker) != 1:
            raise ValueError(f'Cannot extract {game} recovery module')
        start = source.index(marker) + len(marker)
        end = source.index('})();', start) + len('})()')
        parts.append(f'{game}RecoveryModules ||= ' + source[start:end] + ';')
    marker = 'const recoveryModules = '
    if source.count(marker) != 1:
        raise ValueError('Cannot extract sum recovery module')
    start = source.index(marker) + len(marker)
    end = source.index('})();', start) + len('})()')
    parts.append('recoveryModules ||= ' + source[start:end] + ';')
    return '\n'.join(parts).encode('utf-8')


def fixed_game_script(site, selected=None):
    """Keep only the isolated model selected by a fixed game page."""
    source = (site / 'game.js').read_text(encoding='utf-8')
    if selected is not None and selected not in (*ISOLATED_GAMES, *DAILY_DATA_GAMES, *OTHER_DAILY_GAMES, 'slide', 'non-daily', 'daily'):
        raise ValueError('Unknown isolated game')
    for game in ISOLATED_GAMES:
        if game == selected:
            continue
        start = f'const {game}Five=(()=>{{'
        end = f'let {game}Difficulty='
        if source.count(start) != 1 or source.count(end) != 1:
            raise ValueError(f'Cannot isolate {game} game logic')
        before, rest = source.split(start, 1)
        _, after = rest.split(end, 1)
        source = before + f'const {game}Five=null;\n' + end + after
    # Fixed pages never enter another game's slide or lights board.
    if selected in ('non-daily', 'slide') or selected in (*ISOLATED_GAMES, *DAILY_DATA_GAMES, *OTHER_DAILY_GAMES):
        unused_data = [] if selected == 'lights' else ['lightsBoards']
        if selected != 'slide':
            unused_data.append('slideCandidates')
        for name in unused_data:
            marker = f'const {name}='
            if source.count(marker) != 1:
                raise ValueError(f'Cannot isolate {name}')
            start = source.index(marker) + len(marker)
            data, length = json.JSONDecoder().raw_decode(source[start:])
            if not isinstance(data, dict) or source[start + length:start + length + 1] != ';':
                raise ValueError(f'Invalid {name} data')
            source = source[:start] + 'null' + source[start + length:]
    # Other daily games load sort data only for post-clear recommendations.
    if selected in ('non-daily', 'slide') or selected in (*ISOLATED_GAMES, *DAILY_DATA_GAMES, *OTHER_DAILY_GAMES):
        marker = 'const sortTrialBoards='
        if source.count(marker) != 1:
            raise ValueError('Cannot isolate sort trial data')
        start = source.index(marker) + len(marker)
        data, length = json.JSONDecoder().raw_decode(source[start:])
        if data != json.loads((site / 'sort-levels.json').read_text(encoding='utf-8')):
            raise ValueError('sort-levels.json does not match sortTrialBoards')
        if selected != 'sort':
            source = source[:start] + 'null' + source[start + length:]
        if selected in (*DAILY_DATA_GAMES, *OTHER_DAILY_GAMES):
            source = source.replace(marker, 'let sortTrialBoards=', 1)
    # Non-daily pages do not inspect daily records or offer recommendations.
    if selected in ('non-daily', 'slide') or selected in ISOLATED_GAMES:
        for name in ('circuitRecoveryModules', 'lightsRecoveryModules',
                     'gardenRecoveryModules', 'pathRecoveryModules',
                     'recoveryModules', 'sortRecoveryModules'):
            marker = f'const {name}'
            if source.count(marker) != 1:
                raise ValueError(f'Cannot isolate {name}')
            start = source.index(marker)
            end = source.index('})();', start) + len('})();')
            source = source[:start] + f'const {name}=null;' + source[end:]
    elif selected in (*DAILY_DATA_GAMES, *OTHER_DAILY_GAMES):
        if selected in ('swap', 'balance'):
            marker = 'const recoveryModules = '
            if source.count(marker) != 1:
                raise ValueError('Cannot isolate sum recovery module')
            start = source.index(marker)
            end = source.index('})();', start) + len('})();')
            source = source[:start] + 'let recoveryModules=null;' + source[end:]
        for game in RECOVERY_GAMES:
            marker = f'const {game}RecoveryModules='
            if source.count(marker) != 1:
                raise ValueError(f'Cannot isolate {game} recovery module')
            if game == selected:
                source = source.replace(marker, f'let {game}RecoveryModules=', 1)
            else:
                start = source.index(marker)
                end = source.index('})();', start) + len('})();')
                source = source[:start] + f'let {game}RecoveryModules=null;' + source[end:]
        marker = 'async function findUntouchedDaily() {'
        loader = '''let dailyRecoveryLoading;
function loadDailyRecovery() {
  dailyRecoveryLoading ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('daily-recovery.js', dailyAssetBase);
    script.onload = () => { script.remove(); resolve(); };
    script.onerror = () => { script.remove(); reject(Error('daily recovery unavailable')); };
    document.head.append(script);
  }).catch(error => { dailyRecoveryLoading = null; throw error; });
  return dailyRecoveryLoading;
}
let sortDataLoading;
function loadSortData() {
  if (sortTrialBoards) return Promise.resolve();
  sortDataLoading ||= fetch(new URL('sort-levels.json', dailyAssetBase))
    .then(response => {
      if (!response.ok) throw Error('sort data unavailable');
      return response.json();
    }).then(data => { sortTrialBoards = data; })
    .catch(error => { sortDataLoading = null; throw error; });
  return sortDataLoading;
}
'''
        if source.count(marker) != 1:
            raise ValueError('Cannot insert recovery loader')
        source = source.replace(marker, loader + marker, 1)
        marker = "    if (!candidates.length) return 'all-cleared';\n    if (!gardenLevels || !sumLevels || !pathLevels) {"
        if source.count(marker) != 1:
            raise ValueError('Cannot defer recovery loading')
        source = source.replace(marker, '''    if (!candidates.length) return 'all-cleared';
    const recovery = {circuit:circuitRecoveryModules, lights:lightsRecoveryModules,
      garden:gardenRecoveryModules, sum:recoveryModules, path:pathRecoveryModules, sort:sortRecoveryModules};
    const recoveryLoad = candidates.some(game => game in recovery && !recovery[game])
      ? loadDailyRecovery() : Promise.resolve();
    if (!gardenLevels || !sumLevels || !pathLevels) {''', 1)
        old_levels = '''    if (!gardenLevels || !sumLevels || !pathLevels) {
      if (!dailyAssetBase) throw Error('daily data path unavailable');
      dailyLevelsLoading ||= Promise.all([gardenLevels,sumLevels,pathLevels].map(async (levels,index) => {
        if (levels) return levels;
        const game=['garden','sum','path'][index];
        const response=await fetch(new URL(`${game}-levels.json`,dailyAssetBase));
        if (!response.ok) throw Error('daily data unavailable');
        return response.json();
      })).then(([garden,sum,path])=>{gardenLevels ||= garden;sumLevels ||= sum;pathLevels ||= path;})
        .catch(error=>{dailyLevelsLoading=null;throw error});
      await dailyLevelsLoading;
    }'''
        new_levels = '''    const neededLevels = ['garden','sum','path'].filter(game => candidates.includes(game));
    dailyLevelsLoading ||= {};
    await Promise.all([recoveryLoad, candidates.includes('sort') ? loadSortData() : Promise.resolve(), ...neededLevels.map(game => {
      if (({garden:gardenLevels,sum:sumLevels,path:pathLevels})[game]) return;
      if (!dailyAssetBase) return Promise.reject(Error('daily data path unavailable'));
      dailyLevelsLoading[game] ||= fetch(new URL(`${game}-levels.json`,dailyAssetBase))
        .then(response => {
          if (!response.ok) throw Error('daily data unavailable');
          return response.json();
        }).then(levels => {
          if (game === 'garden') gardenLevels ||= levels;
          else if (game === 'sum') sumLevels ||= levels;
          else pathLevels ||= levels;
        }).catch(error => { delete dailyLevelsLoading[game]; throw error; });
      return dailyLevelsLoading[game];
    })]);'''
        if source.count(old_levels) != 1:
            raise ValueError('Cannot defer unused daily data')
        source = source.replace(old_levels, new_levels, 1)
    # The selected game retains its own data; recommendation loads missing data
    # from the same immutable release only after a daily clear.
    if selected is not None:
        for declaration in ('const gardenLevels=', 'const sumLabels=', 'const pathLabels='):
            if source.count(declaration) != 1:
                raise ValueError(f'Cannot make {declaration} mutable')
            source = source.replace(declaration, 'let ' + declaration[6:], 1)
        for name in ('gardenLevels', 'sumLevels', 'pathLevels'):
            if name == f'{selected}Levels':
                continue
            marker = f'{name}='
            if source.count(marker) != 1:
                raise ValueError(f'Cannot isolate {name} data')
            start = source.index(marker) + len(marker)
            data, length = json.JSONDecoder().raw_decode(source[start:])
            data_file = site / f'{name.removesuffix("Levels")}-levels.json'
            if data != json.loads(data_file.read_text(encoding='utf-8')):
                raise ValueError(f'{data_file.name} does not match {name}')
            source = source[:start] + 'null' + source[start + length:]
    return source.encode('utf-8')


def fixed_game_chunks(site, selected=None):
    """Split fixed scripts at statement boundaries without reordering execution."""
    script = fixed_game_script(site, selected)
    storage_start = b'function dailyStorage('
    storage_end = b'const sortTrialBoards=' if b'const sortTrialBoards=' in script else b'let sortTrialBoards='
    shared_start = b'function isGameClear(result) {'
    for marker in (storage_start, storage_end, shared_start):
        if script.count(marker) != 1:
            raise ValueError('Cannot split fixed game runtime')
    first, remainder = script.split(storage_start, 1)
    storage, remainder = (storage_start + remainder).split(storage_end, 1)
    game, shared = (storage_end + remainder).split(shared_start, 1)
    common_start = b'const gardenLabels='
    recovery_markers = (b'const sortRecoveryModules=', b'let sortRecoveryModules=')
    if game.count(common_start) != 1 or sum(game.count(marker) for marker in recovery_markers) != 1:
        raise ValueError('Cannot split common game runtime')
    data, common = game.split(common_start, 1)
    recovery_start = next(marker for marker in recovery_markers if marker in common)
    common, tail = (common_start + common).split(recovery_start, 1)
    return first, storage, data, common, recovery_start + tail, shared_start + shared


def fixed_pages(site, release, measurement_id=''):
    if not re.fullmatch(r'[a-f0-9]{40}', release):
        raise ValueError('Invalid release identifier')
    catalog = read_catalog(site)
    template = (site / 'game.html').read_text(encoding='utf-8')
    result = {}
    for game, metadata in catalog.items():
        if not re.fullmatch(r'[a-z]+', game):
            raise ValueError('Invalid game identifier')
        title = html.escape(metadata['title'], quote=True)
        instructions = html.escape(metadata['instructions'], quote=True)
        page = template.replace('<body>', f'<body data-game="{game}">')
        for guide in ('path', 'garden', 'circuit', 'sum', 'sort', 'balance', 'swap', 'lights', 'three', 'number', 'mirror', 'series', 'shift', 'slide', 'memory', 'code', 'recall', 'timing', 'order', 'dodge'):
            opening = f'<section id="{guide}-guide" class="game-guide" hidden>'
            if game == guide:
                page = page.replace(opening, opening.replace(' hidden>', '>'))
            else:
                page = re.sub(re.escape(opening) + r'.*?</section>', '', page, flags=re.DOTALL)
        page_title = f"{metadata['title']} | 無料ブラウザゲーム | Kihamda Games"
        description = metadata['instructions'] + ' 無料でブラウザから遊べます。'
        url = BASE_URL + f'play-{game}.html'
        image = BASE_URL + f'kg-releases/{release}/og-{game}.png'
        page = page.replace('<title>ゲーム | Kihamda Games</title>',
                            f'<title>{html.escape(page_title)}</title>')
        page = page.replace('<h1 id="title">ゲーム</h1>', f'<h1 id="title">{title}</h1>')
        page = page.replace('<p id="instructions"></p>',
                            f'<p id="instructions">{instructions}</p><noscript><p>このゲームはJavaScriptを使います。</p></noscript>')
        for name in ('style.css', 'catalog.js', 'swap-five.js', 'game.js'):
            page = page.replace(f'"{name}"', f'"/kg-releases/{release}/{name}"')
        script = (f'game-{game}.js' if game in (*ISOLATED_GAMES, *DAILY_DATA_GAMES, *OTHER_DAILY_GAMES, 'slide') else
                  'game-non-daily.js' if game in NON_DAILY_GAMES else
                  'game-no-shift.js')
        page = page.replace(f'/kg-releases/{release}/game.js', f'/kg-releases/{release}/{script}')
        game_tag = f'<script src="/kg-releases/{release}/{script}" defer></script>'
        if page.count(game_tag) != 1:
            raise ValueError('Cannot insert shared fixed game runtime')
        page = page.replace(game_tag, game_tag + ''.join(
            f'<script src="/kg-releases/{release}/{name}" defer></script>'
            for name in ('game-storage.js', script.replace('.js', '-data.js'), 'game-common.js',
                         script.replace('.js', '-tail.js'), 'game-shared.js')
        ), 1)
        if game != 'swap':
            page = page.replace(f'<script src="/kg-releases/{release}/swap-five.js" defer></script>', '')
        page = page.replace('href="about.html"', 'href="/site-info.html"')
        tags = f'<meta name="description" content="{html.escape(description, quote=True)}"><link rel="canonical" href="{url}">'
        for key, value in [('og:type', 'website'), ('og:title', page_title), ('og:description', description), ('og:image', image), ('og:image:width', '1200'), ('og:image:height', '630'), ('og:image:alt', f"{metadata['title']}のゲーム紹介画像"), ('og:url', url)]:
            tags += f'<meta property="{key}" content="{html.escape(value, quote=True)}">'
        tags += '<meta name="twitter:card" content="summary_large_image">'
        tags += json_ld({'@context': 'https://schema.org', '@type': 'VideoGame', 'name': metadata['title'], 'description': description, 'url': url, 'image': image, 'applicationCategory': 'Game', 'operatingSystem': 'Web browser', 'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'JPY'}})
        tags += json_ld({'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': 1, 'name': 'Kihamda Games', 'item': BASE_URL}, {'@type': 'ListItem', 'position': 2, 'name': metadata['title'], 'item': url}]})
        page = page.replace('</head>', tags + '</head>')
        result[f'play-{game}.html'] = analytics_page(page, measurement_id).encode('utf-8')
    return result


def fixed_home(site, release, pages, measurement_id=''):
    home = (site / 'index.html').read_text(encoding='utf-8')
    for name in pages:
        game = name.removeprefix('play-').removesuffix('.html')
        home = home.replace(f'game.html?game={game}&amp;', f'/{name}?')
        home = home.replace(f'game.html?game={game}"', f'/{name}"')
    home = home.replace('href="style.css"', f'href="/kg-releases/{release}/style.css"')
    home = home.replace("'swap-five.js'", f"'/kg-releases/{release}/swap-five.js'")
    home = home.replace("'garden-levels.json'", f"'/kg-releases/{release}/garden-levels.json'")
    home = home.replace("'sum-levels.json'", f"'/kg-releases/{release}/sum-levels.json'")
    home = home.replace("'path-levels.json'", f"'/kg-releases/{release}/path-levels.json'")
    home = home.replace("'sort-levels.json'", f"'/kg-releases/{release}/sort-levels.json'")
    home = home.replace('href="about.html"', 'href="/site-info.html"')
    home = home.replace('content="https://game.kihamda.net/og-home.png"', f'content="{BASE_URL}kg-releases/{release}/og-home.png"')
    return analytics_page(home, measurement_id).encode('utf-8')


def fixed_info(site, release):
    if not re.fullmatch(r'[a-f0-9]{40}', release):
        raise ValueError('Invalid release identifier')
    page = (site / 'about.html').read_text(encoding='utf-8')
    page = page.replace('href="style.css"', f'href="/kg-releases/{release}/style.css"')
    page = page.replace('</head>', '<link rel="canonical" href="https://game.kihamda.net/site-info.html"></head>')
    return page.encode('utf-8')
