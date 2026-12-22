"""BACI (8.8 GB of CSV) -> small per-year parquet tables in .cache/trade/.

Streams each year straight out of the zip, three years at a time, so nothing is unpacked to disk.
"""
import concurrent.futures as cf, re, subprocess, sys, zipfile
from pathlib import Path

CACHE = Path(__file__).resolve().parent.parent / '.cache'
ZIP, OUT = CACHE / 'baci_hs92.zip', CACHE / 'trade'


def year(member):
    import duckdb
    y = int(re.search(r'_Y(\d{4})_', member)[1])
    done = OUT / f'{y}.ok'
    if done.exists():
        return f'have {y}'
    unzip = subprocess.Popen(['unzip', '-p', str(ZIP), member], stdout=subprocess.PIPE)
    fifo = f'/dev/fd/{unzip.stdout.fileno()}'
    db = duckdb.connect(config={'threads': 2, 'memory_limit': '4GB'})
    # v = thousand US$, q = tonnes ("NA" where nobody reported a weight)
    db.execute(f"""create table f as select i::int i, j::int j, k[:4] h, sum(v::double) v,
        sum(case when q_ > 0 then v::double end) vq, sum(case when q_ > 0 then q_ end) q
        from (select *, try_cast(trim(q) as double) q_ from read_csv('{fifo}', header=true, all_varchar=true))
        group by all""")
    if unzip.wait():
        raise RuntimeError(f'unzip failed for {member}')
    for name, sql in {
        'pair': 'select i, j, sum(v) v from f group by all',
        'exp': 'select i c, h, sum(v) v, sum(vq) vq, sum(q) q from f group by all',
        'imp': 'select j c, h, sum(v) v, sum(vq) vq, sum(q) q from f group by all',
        'full': 'select * from f',
    }.items():
        db.execute(f"copy ({sql}) to '{OUT}/{name}_{y}.parquet'")
    total = db.execute('select sum(v)/1e9 from f').fetchone()[0]
    done.touch()
    return f'{y}: ${total:.2f} trillion of goods'


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    members = [n for n in zipfile.ZipFile(ZIP).namelist() if '_Y' in n]
    subprocess.run(['unzip', '-qo', str(ZIP), 'country_codes*', 'product_codes*', '-d', str(OUT)], check=True)
    with cf.ProcessPoolExecutor(3) as ex:
        for r in ex.map(year, reversed(members)):
            print(r, flush=True)
