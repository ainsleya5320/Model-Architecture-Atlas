"""WTO-OECD balanced trade in services (3 GB of CSV) -> .cache/trade/services.parquet, streamed from the zip."""
import subprocess, zipfile
import duckdb
from common import CACHE

OUT = CACHE / 'trade' / 'services.parquet'
OUT.parent.mkdir(exist_ok=True)
if OUT.exists():
    print('have services')
else:
    big = max(zipfile.ZipFile(CACHE / 'batis.zip').infolist(), key=lambda i: i.file_size).filename
    p = subprocess.Popen(['unzip', '-p', str(CACHE / 'batis.zip'), big.replace('[', '[[]')], stdout=subprocess.PIPE)
    db = duckdb.connect(config={'threads': 4})
    # S is the total, SA..SL its twelve parts; three-letter codes are finer still and are skipped
    db.execute(f"""copy (select Reporter i, Partner j, Item_code k, Year::int y, Balanced_value::double v
        from read_csv('/dev/fd/{p.stdout.fileno()}', header=true, all_varchar=true)
        where Flow='X' and type_Reporter='c' and type_Partner='c' and length(Item_code)<=2 and try_cast(Balanced_value as double)>0) to '{OUT}'""")
    if p.wait():
        OUT.unlink()
        raise SystemExit('unzip failed')
    print(db.execute(f"select k, count(*), min(y), max(y), round(sum(v) filter (y=2023)/1e3), round(sum(v) filter (y=2024)/1e3) from '{OUT}' group by 1 order by 1").fetchall())
    print(db.execute(f"select i, count(*) n from '{OUT}' where k='S' and y=2023 and not regexp_matches(i,'^[A-Z][A-Z]$') group by 1").fetchall())
