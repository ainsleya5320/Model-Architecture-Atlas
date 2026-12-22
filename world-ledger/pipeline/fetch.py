"""Download every raw source into .cache/. Finished files are skipped; pass --fresh to refetch.

Everything here is public and needs no key. BACI is one 2.4 GB zip, so it comes last in
the list but starts at the same time as the rest.
"""
import concurrent.futures as cf, json, re, subprocess, sys, time
from pathlib import Path

CACHE = Path(__file__).resolve().parent.parent / '.cache'
FRESH = '--fresh' in sys.argv

WDI = """NY.GDP.MKTP.CD NY.GDP.PCAP.CD NY.GDP.PCAP.PP.CD SP.POP.TOTL NE.CON.PRVT.ZS NE.CON.GOVT.ZS
NE.GDI.FTOT.ZS NE.GDI.TOTL.ZS NE.EXP.GNFS.ZS NE.IMP.GNFS.ZS NE.CON.TOTL.ZS PA.NUS.PPPC.RF
BX.GSR.NFSV.CD BM.GSR.NFSV.CD BX.TRF.PWKR.CD.DT NV.AGR.TOTL.ZS NV.IND.MANF.ZS NV.IND.TOTL.ZS
NV.SRV.TOTL.ZS FP.CPI.TOTL.ZG""".split()
IMF = 'NGDPD NGDP_RPCH PCPIPCH BCA_NGDPD GGXCNL_NGDP GGXWDG_NGDP LUR'.split()
ICP = ['PX.WL', 'PCAP.CD']
# FRED serves BLS average prices as CSV without a key. (id, item, factor to our unit)
FRED = """APU0000701312 APU0000702111 APU0000708111 APU0000709112 APU0000715211 APU0000706111
APU0000703112 APU0000712112 APU0000712311 APU0000701111 APU0000711211 APU000074714 APU000074717
APU000072610 APU0000717311 DEXCAUS DEXUSEU""".split()


def get(url, tries=6):
    """Plain curl: the IMF and FRED refuse or stall Python's client, and serve curl happily."""
    for i in range(tries):
        r = subprocess.run(['curl', '-sSL', '--compressed', '-m', '170', '-w', '\n%{http_code}', url], capture_output=True)
        body, _, code = r.stdout.rpartition(b'\n')
        code = code.decode()
        if r.returncode == 0 and code == '200':
            return body
        if code in ('400', '401', '403', '404') or i == tries - 1:
            raise RuntimeError(f'{code} {r.stderr.decode().strip()} {url}')
        time.sleep(2 ** i + (5 if code == '429' else 0))


def save(name, url):
    f = CACHE / name
    if f.exists() and not FRESH:
        return f'have  {name}'
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_suffix(f.suffix + '.part')
    tmp.write_bytes(get(url))
    tmp.rename(f)
    return f'saved {name}'


def baci():
    f = CACHE / 'baci_hs92.zip'
    if f.exists() and not FRESH:
        return 'have  baci_hs92.zip'
    page = get('https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37').decode('latin1')
    url = sorted(re.findall(r'https://[^"]*BACI_HS92_V\d+\.zip', page))[-1]
    subprocess.run(['curl', '-sSfL', '--retry', '5', '-C', '-', '-o', str(f) + '.part', url], check=True)
    Path(str(f) + '.part').rename(f)
    return 'saved baci_hs92.zip'


def wfp():
    pkg = json.loads(get('https://data.humdata.org/api/3/action/package_show?id=global-wfp-food-prices'))['result']
    yearly = sorted((r for r in pkg['resources'] if re.search(r'prices 20\d\d$', r['name'])), key=lambda r: r['name'])
    return '; '.join(save(f"wfp/{r['name'][-4:]}.csv", r['url']) for r in yearly[-2:])


def pink():
    page = get('https://www.worldbank.org/en/research/commodity-markets').decode()
    return save('pink.xlsx', re.search(r'https://[^"]*CMO-Historical-Data-Monthly\.xlsx', page)[0])


def oil():
    """EU weekly pump prices, taxes included."""
    page = get('https://energy.ec.europa.eu/data-and-analysis/weekly-oil-bulletin_en').decode()
    return save('eu_oil.xlsx', 'https://energy.ec.europa.eu' + re.search(
        r'href="([^"]*filename=Weekly%20Oil%20Bulletin%20Weekly%20prices%20with%20Taxes[^"]*\.xlsx)"', page)[1])


def comtrade():
    """What each country itself declared, before anyone reconciled it. One call per reporter."""
    ref = json.loads(get('https://comtradeapi.un.org/files/v1/app/reference/Reporters.json').decode('utf-8-sig'))
    codes = [r['reporterCode'] for r in ref['results'] if not r.get('isGroup') and not r.get('entryExpiredDate')]

    def one(c):
        f = CACHE / f'comtrade/{c}.json'
        if f.exists() and not FRESH:
            return
        f.parent.mkdir(parents=True, exist_ok=True)
        for y in (2024, 2023):
            u = (f'https://comtradeapi.un.org/public/v1/preview/C/A/HS?reporterCode={c}&period={y}&cmdCode=TOTAL'
                 '&flowCode=X,M&partner2Code=0&customsCode=C00&motCode=0')
            rows = json.loads(get(u, 8)).get('data') or []
            if rows:
                break
        f.write_text(json.dumps([[y, r['partnerCode'], r['flowCode'], r['primaryValue']] for r in rows]))
    with cf.ThreadPoolExecutor(3) as ex:
        errs = [r for r in ex.map(lambda c: _try(one, c), codes) if r]
    return f'comtrade: {len(codes)} reporters, {len(errs)} failed {errs[:3]}'


def _try(fn, *a):
    try:
        fn(*a)
    except Exception as e:
        return f'{a}: {e!r}'


JOBS = [baci, wfp, pink, oil, comtrade] + [
    (lambda n=n, u=u: save(n, u)) for n, u in
    [(f'wdi/{i}.json', f'https://api.worldbank.org/v2/country/all/indicator/{i}?format=json&date=1995:2025&per_page=20000') for i in WDI]
    + [(f'imf/{i}.json', f'https://www.imf.org/external/datamapper/api/v1/{i}') for i in IMF]
    + [(f'icp/{c}.json', f'https://api.worldbank.org/v2/sources/90/country/all/series/all/classification/{c}/time/YR2021?format=json&per_page=30000') for c in ICP]
    + [(f'fred/{i}.csv', f'https://fred.stlouisfed.org/graph/fredgraph.csv?id={i}') for i in FRED]
    + [('wb_countries.json', 'https://api.worldbank.org/v2/country?format=json&per_page=400'),
       ('icp_series.json', 'https://api.worldbank.org/v2/sources/90/series?format=json&per_page=500'),
       ('bigmac.csv', 'https://raw.githubusercontent.com/TheEconomist/big-mac-data/master/output-data/big-mac-full-index.csv'),
       ('statcan.zip', 'https://www150.statcan.gc.ca/n1/tbl/csv/18100245-eng.zip'),
       ('batis.zip', 'https://www.wto.org/english/res_e/statis_e/daily_update_e/OECD-WTO_BATIS_data_BPM6-1.zip'),
       ('hs92_names.csv', 'https://raw.githubusercontent.com/cid-harvard/classifications/master/product/HS/IntlAtlas/out/hs92_atlas.csv'),
       ('hs_ref.json', 'https://comtradeapi.un.org/files/v1/app/reference/H0.json'),
       ('elec.json', 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/nrg_pc_204?format=JSON&nrg_cons=KWH2500-4999&unit=KWH&tax=I_TAX&currency=EUR&sinceTimePeriod=2023-S1')]]

if __name__ == '__main__':
    CACHE.mkdir(exist_ok=True)
    bad = 0
    with cf.ThreadPoolExecutor(12) as ex:
        for fu in cf.as_completed([ex.submit(j) for j in JOBS]):
            try:
                print(fu.result(), flush=True)
            except Exception as e:
                bad += 1
                print('FAILED', repr(e), flush=True)
    sys.exit(bool(bad))
