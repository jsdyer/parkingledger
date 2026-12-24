"""Aggregate both municipal downloads locally. Never publish ticket-level data."""
import csv
import hashlib
import json
import shutil
import sys
import tempfile
import urllib.request
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONFIG = json.loads(Path(__file__).with_suffix('.json').read_text())
FIELDS = 'block street entrydate bylaw section status infractiontext year bi_id'.split()


def read(file, source, series, labels):
    counts = Counter()
    seen = set()
    months = defaultdict(set)
    digest = hashlib.sha256()
    with file.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1048576), b''):
            digest.update(chunk)
    if digest.hexdigest() != source['sha256']:
        raise ValueError(f"Unexpected download for {source['id']}. Review SHA-256 {digest.hexdigest()}.")
    with file.open(encoding='utf-8-sig', newline='') as stream:
        reader = csv.reader(stream, delimiter=';', strict=True)
        if next(reader) != FIELDS:
            raise ValueError('Changed fields')
        for block, street, day, bylaw, sec, status, description, year, row in reader:
            if year not in source['counts'] or not row or row in seen:
                raise ValueError('Unknown year, blank or duplicate record key')
            seen.add(row)
            if day[:4] != year or not block.isdigit() or not street:
                raise ValueError('Review date or block')
            month = date.fromisoformat(day).month
            months[year].add(month)
            counts[year] += 1
            key = (street, int(block))
            code = (bylaw, sec)
            if description:
                labels[code][description] += 1
            by_month, by_code = series[key][year]
            by_month[month-1] += 1
            by_code[code][month-1] += 1
    if dict(counts) != source['counts'] or any(
        months[y] != set(range(1, source['lastMonth']+1)) for y in counts
    ):
        raise ValueError('Incomplete year or period')


def validate(index, chunks):
    if len(index['blocks']) != len(set((b[0], b[1]) for b in index['blocks'])):
        raise ValueError('Duplicate block')
    for year in index['years']:
        totals = Counter()
        for i, (_, _, chunk) in enumerate(index['blocks']):
            item = chunks[chunk][str(i)].get(year)
            if item:
                months, codes = item
                if len(months) != index['periods'][year] or min(months) < 0:
                    raise ValueError('Months do not match coverage')
                if [sum(ns[m] for code, ns in codes) for m in range(len(months))] != months:
                    raise ValueError('Offence counts differ')
                totals[i] = sum(months)
        if sum(totals.values()) != index['totals'][year]:
            raise ValueError('Incorrect year total')
        if index['leaders'][year] != [i for i, n in totals.most_common(index['defaults']['limit'])]:
            raise ValueError('Incorrect ranking')
        if index['leaderCounts'][year] != [totals[i] for i in index['leaders'][year]]:
            raise ValueError('Incorrect leading counts')


def aggregate(files, config):
    series = defaultdict(lambda: defaultdict(lambda: ([0]*12, defaultdict(lambda: [0]*12))))
    labels = defaultdict(Counter)
    periods, totals = {}, {}
    for source, path in zip(config['sources'], files, strict=True):
        if set(source['counts']) & set(totals):
            raise ValueError('Overlapping releases')
        totals.update(source['counts'])
        periods.update(dict.fromkeys(source['counts'], source['lastMonth']))
        read(path, source, series, labels)
    years = sorted(totals)
    keys = sorted(series)
    codes = sorted({c for data in series.values() for month, values in data.values() for c in values})
    ids = {value: i for i, value in enumerate(codes)}
    def caption(c):
        # A display aid only. Group by the published bylaw and section, including blank descriptions.
        return min(labels[c], key=lambda x: (-labels[c][x], x), default='')
    index = dict(**config, years=years, blocks=[], periods=periods, totals=totals,
                 codes=[[*c, caption(c)] for c in codes], leaders={}, leaderCounts={})
    chunks = []
    for i, key in enumerate(keys):
        if i % 180 == 0:
            chunks.append({})
        index['blocks'].append([*key, len(chunks)-1])
        chunks[-1][str(i)] = {
            y: [months[:periods[y]], sorted([[ids[c], n[:periods[y]]] for c, n in counts.items()])]
            for y, (months, counts) in sorted(series[key].items())
        }
    for y in years:
        ranked = [(i, sum(data[y][0])) for i, data in enumerate(map(series.get, keys)) if y in data]
        index['leaders'][y] = [i for i, n in sorted(ranked, key=lambda pair: -pair[1])[:config['defaults']['limit']]]
        index['leaderCounts'][y] = [sum(series[keys[i]][y][0]) for i in index['leaders'][y]]
    validate(index, chunks)
    return index, chunks


def save(target, data):
    content = json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n'
    if target.exists() and target.read_text(encoding='utf8') != content:
        raise ValueError('Keep previous captures and pick a new date')
    target.write_text(content, encoding='utf8')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp:
        files = [Path(path) for path in sys.argv[1:]]
        if not files:
            for source in CONFIG['sources']:
                file = Path(tmp) / (source['id'] + '.csv')
                with urllib.request.urlopen(source['file'], timeout=240) as stream, file.open('wb') as out:
                    shutil.copyfileobj(stream, out)
                files.append(file)
        index, chunks = aggregate(files, CONFIG)
    base = ROOT / 'web' / ('vancouver-' + CONFIG['captured'])
    base.mkdir(exist_ok=True)
    for i, chunk in enumerate(chunks):
        save(base / f'{i}.json', chunk)
    save(base.with_suffix('.json'), index)
    print(len(index['blocks']), 'block/street pairs.', len(chunks), 'detail files.')
