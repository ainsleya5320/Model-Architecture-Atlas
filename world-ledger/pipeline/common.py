"""Shared bits: country identity, rounding, output."""
import csv, json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE, DATA = ROOT / '.cache', ROOT / 'app' / 'data'
YEARS = list(range(1995, 2025))

# BACI's few non-ISO or defunct reporters, folded into the country people will look for.
FOLD = {'S19': 'TWN', 'ZA1': 'ZAF', 'SCG': 'SRB', 'ANT': 'CUW'}
DROP = {'PUS', 'IOT', 'ATF', 'R20', 'CSK', 'DDR', 'SUN', 'PCN'}
NAMES = dict(p.split('=') for p in """USA=United States|KOR=South Korea|PRK=North Korea|TWN=Taiwan|HKG=Hong Kong|MAC=Macao
VNM=Vietnam|RUS=Russia|TUR=Türkiye|CIV=Côte d'Ivoire|CUW=Curaçao|BLM=Saint Barthélemy|LAO=Laos|MDA=Moldova|TZA=Tanzania
BOL=Bolivia|VGB=British Virgin Islands|CYM=Cayman Islands|CXR=Christmas Island|CCK=Cocos Islands|COK=Cook Islands
COD=DR Congo|COG=Congo Republic|CAF=Central African Republic|DOM=Dominican Republic|FLK=Falkland Islands|FSM=Micronesia
BIH=Bosnia and Herzegovina|BRN=Brunei|MHL=Marshall Islands|MNP=Northern Mariana Islands|NFK=Norfolk Island|PSE=Palestine
SLB=Solomon Islands|SXM=Sint Maarten|STP=São Tomé and Príncipe|TCA=Turks and Caicos|WLF=Wallis and Futuna|MYT=Mayotte
CPV=Cape Verde|VCT=Saint Vincent|BEL=Belgium|DEU=Germany|SDN=Sudan|SRB=Serbia|ZAF=South Africa""".replace('\n', '|').split('|'))
# world-atlas shape ids where BACI's number differs from ISO's
SHAPE = {'USA': '840', 'FRA': '250', 'IND': '356', 'NOR': '578', 'CHE': '756', 'TWN': '158',
         'DEU': '276', 'BEL': '056', 'SDN': '729'}   # and the ones a predecessor state's number would overwrite


def countries():
    """-> (baci code -> iso3, iso3 -> {name, shape})"""
    f = next((CACHE / 'trade').glob('country_codes*.csv'))
    code, info = {}, {}
    for r in csv.DictReader(open(f, encoding='utf8')):
        iso = FOLD.get(r['country_iso3'], r['country_iso3'])
        if iso in DROP:
            continue
        code[int(r['country_code'])] = iso
        if r['country_iso3'] == iso or iso not in info:
            info[iso] = {'n': NAMES.get(iso, r['country_name']), 'm': SHAPE.get(iso, r['country_code'].zfill(3))}
    return code, info


def good_file(h):
    """Goods are filed four HS chapters to a file. The app's goodFile() must agree."""
    return f'p/{int(h[:2]) // 4:02d}.json'


def sig(x, n=3):
    """Round to n significant figures and drop a pointless .0"""
    if x is None or x != x:
        return None
    x = float(f'{x:.{n}g}')
    return int(x) if x == int(x) else x


def write(name, obj):
    f = DATA / name
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    return f'{name} {f.stat().st_size / 1024:.0f} KB'
