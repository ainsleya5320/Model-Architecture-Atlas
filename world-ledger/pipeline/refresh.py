"""Everything, in order: fetch, crunch, build, check. Pass --fresh to download again."""
import shutil, subprocess, sys
from pathlib import Path

here = Path(__file__).resolve().parent
run = lambda f, *a: subprocess.Popen([sys.executable, str(here / f), *a])
if run('fetch.py', *sys.argv[1:]).wait():
    print('Some downloads failed (see above); building with what is there.')
if '--fresh' in sys.argv:
    shutil.rmtree(here.parent / '.cache' / 'trade', ignore_errors=True)
if any([p.wait() for p in [run('trade.py'), run('services.py')]]):
    sys.exit('crunching the trade files failed')
if any([p.wait() for p in [run('build_trade.py'), run('build_macro.py'), run('build_prices.py')]]):
    sys.exit('a build step failed')
sys.exit(run('check.py').wait())
