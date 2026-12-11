"""Minify JavaScript assets without changing cross-script bindings."""
import json
from pathlib import Path
import subprocess


def minify_assets(files):
    scripts = {name: body.decode('utf-8') for name, body in files.items() if name.endswith('.js')}
    result = subprocess.run(
        ['node', str(Path(__file__).with_name('minify-assets.cjs'))],
        input=json.dumps(scripts, ensure_ascii=False), text=True, encoding='utf-8',
        stdout=subprocess.PIPE, check=True,
    )
    files.update({name: body.encode('utf-8') for name, body in json.loads(result.stdout).items()})
