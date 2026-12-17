"""Recreate the fixed Toronto ticket ledger from reviewed city ZIPs (standard library)."""
import argparse
import csv
import hashlib
import io
import json
import os
import tempfile
import urllib.request
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
HEAD = "TAG_NUMBER_MASKED DATE_OF_INFRACTION INFRACTION_CODE INFRACTION_DESCRIPTION SET_FINE_AMOUNT TIME_OF_INFRACTION LOCATION1 LOCATION2 LOCATION3 LOCATION4 PROVINCE".split()
HOURS = {f"{h:02d}{m:02d}": h for h in range(24) for m in range(60)}


def records(stream, audit):
    """These reviewed editions store one CSV record per nonempty physical line.

    Six legacy rows have a stray quote in an unused location field. Do not
    let it absorb following tickets. Only accept this with a pinned archive,
    exact width and six unquoted leading fields, then reconcile the exception count.
    """
    for i, line in enumerate(stream, 1):
        line = line.rstrip("\r\n")
        if not line:
            audit["blankLines"] += 1
            continue
        fields = line.split(",")
        if '"' in line:
            try:
                fields = next(csv.reader([line], strict=True))
            except csv.Error as error:
                if len(fields) != len(HEAD) or any('"' in f for f in fields[:6]):
                    raise ValueError(f"Corrupt CSV at line {i}") from error
                audit["addressQuotes"] += 1
        yield i, fields


def parse(source, pin):
    year = pin["year"]
    first = date(year, 1, 1)
    days = {day.strftime("%Y%m%d"): day.month - 1
            for day in (first + timedelta(days=i) for i in range((date(year+1, 1, 1)-first).days))}
    seen = Counter()
    profiles = defaultdict(lambda: ([Counter() for _ in range(12)], [0]*25))
    files = {}
    audit = Counter()
    with ZipFile(source) as archive:
        signatures = set()
        for member in sorted(archive.infolist(), key=lambda item: item.filename):
            sig = member.CRC, member.file_size
            if member.filename in files or sig in signatures:
                raise ValueError(f"Repeated ZIP member in {year}")
            signatures.add(sig)
            n = 0
            footer = False
            with archive.open(member) as data:
                encoding = "utf-16" if data.peek(2)[:2] in [b"\xff\xfe", b"\xfe\xff"] else "latin-1"
                rows = records(io.TextIOWrapper(data, encoding=encoding, newline=""), audit)
                _, header = next(rows, (0, []))
                if [field.strip().upper() for field in header] != HEAD:
                    raise ValueError(f"Unexpected columns in {member.filename}")
                for line_number, row in rows:
                    if footer:
                        raise ValueError(f"Unexpected row after summary in {year}")
                    if pin.get("summary") and row == [f"{n} rows selected."]:
                        footer = True
                        continue
                    if len(row) != len(HEAD):
                        raise ValueError(f"Bad width at {member.filename} line {line_number}")
                    _, day, code, label, fine, hhmm, *_ = row
                    if (day not in days or (code and not code.isdecimal()) or not label.strip()
                            or label.count('"') % 2 or "|" in label or not label.isascii()
                            or not fine.isdecimal() or int(fine) > 10000):
                        raise ValueError(f"Check date, code, description and fine at {member.filename} line {line_number}")
                    seen[day] += 1
                    months, hours = profiles[code, label.strip().upper()]
                    months[days[day]][int(fine)] += 1
                    hours[HOURS.get(hhmm, 24)] += 1
                    n += 1
            if footer != pin.get("summary", False):
                raise ValueError(f"Missing or incorrect summary in {year}")
            if not n:
                raise ValueError(f"No rows in {member.filename}")
            files[member.filename] = n
    if set(seen) != set(days):
        raise ValueError(f"Missing day in {year}")
    groups = []
    for (code, label), (months, hours) in sorted(profiles.items()):
        if sum(hours) != sum(sum(m.values()) for m in months):
            raise ValueError(f"Unbalanced group in {year}")
        groups.append(dict(code=code, label=label, months=months, hours=hours))
    total = sum(files.values())
    if total != pin["rows"] or total != sum(seen.values()) or total != sum(sum(g["hours"]) for g in groups):
        raise ValueError(f"Count mismatch in {year} ({total} rows)")
    unknown = sum(g["hours"][24] for g in groups)
    if unknown != pin["unknownHour"]:
        raise ValueError(f"Unexpected count of invalid times in {year} ({unknown})")
    if audit["addressQuotes"] != pin["addressQuotes"]:
        raise ValueError(f"Unexpected location quoting in {year}")
    return {**pin, "files": files, "blankLines": audit["blankLines"], "groups": groups}


def collect(args):
    pin, folder = args
    year = pin["year"]
    with tempfile.TemporaryFile() as temp:
        if folder:
            stream = (folder / f"{year}.zip").open("rb")
        else:
            stream = urllib.request.urlopen(pin["url"], timeout=180)
        checksum = hashlib.sha256()
        with stream:
            while block := stream.read(1024 * 1024):
                temp.write(block)
                checksum.update(block)
                if temp.tell() > pin["bytes"]:
                    raise ValueError(f"Oversize ZIP {year}")
        if temp.tell() != pin["bytes"] or checksum.hexdigest() != pin["sha256"]:
            raise ValueError(f"Archive changed, review {year}")
        result = parse(temp, pin)
    print(f"{year}: {result['rows']:,} rows reconciled", flush=True)
    return result


def refresh(manifest, dest, folder=None, jobs=1):
    pins = manifest["archives"]
    years = [p["year"] for p in pins]
    if len(years) < 2 or years != list(range(years[0], years[-1] + 1)):
        raise ValueError("Expected consecutive, unique annual releases")
    with ProcessPoolExecutor(jobs) as pool:
        records = list(pool.map(collect, [(p, folder) for p in reversed(pins)]))[::-1]
    output = dict(checked=manifest["checked"], count=sum(y["rows"] for y in records), years=records)
    dest.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=dest.parent, delete=False) as tmp:
        json.dump(output, tmp, sort_keys=True, separators=(",", ":"))
        tmp.write("\n")
    os.chmod(tmp.name, 0o644)
    os.replace(tmp.name, dest)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--archives", type=Path, help="Offline directory of reviewed YYYY.zip files")
    cli.add_argument("--output", type=Path, default=ROOT / "web/data/ledger.json")
    cli.add_argument("--jobs", type=int, default=1)
    args = cli.parse_args()
    refresh(json.loads((ROOT / "sources.json").read_text()), args.output, args.archives, args.jobs)
