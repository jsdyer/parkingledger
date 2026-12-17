import hashlib
import io
import json
import sys
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from refresh import HEAD, collect, parse, refresh


class TorontoImport(unittest.TestCase):
    def fixture(self, edit=None, encoding="utf8", extra=None, header=HEAD, summary=None):
        # Repeated masked tag and same code with different wording are both deliberate.
        day = date(2024,1,1)
        data = [f'***12345,{(day + timedelta(days=i)):%Y%m%d},3,ON PRIVATE PROPERTY,30,0900,NR,"A,B",,,ON'
                for i in range(366)]
        data[0] = '***12345,20240101,3,OLD DESCRIPTION,0,2400,NR,"BROKEN QUOTE,,,ON'
        data[1] = '***12345,20240102,,ON PRIVATE PROPERTY,30,,NR,ADDRESS,,,ON'
        if edit is not None:
            edit(data)
        content = '\n'.join(['', ','.join(header), *data] + ([summary] if summary else []))
        source = io.BytesIO()
        with ZipFile(source, 'w') as archive:
            archive.writestr('file.csv',content.encode(encoding))
            if extra:
                archive.writestr('extra.000',content.encode(encoding))
        return source, dict(year=2024, rows=366, unknownHour=2, addressQuotes=1, summary=bool(summary))

    def test_keeps_missing_code_unknown_times_old_wording_and_zero_fines(self):
        for encoding in ['utf8','utf-16']:
            result = parse(*self.fixture(encoding=encoding, summary="366 rows selected."))
            self.assertEqual(len(result["groups"]),3)
            self.assertEqual(result['files'], {'file.csv':366})
            self.assertEqual(result['blankLines'], 1)
            old = next(g for g in result["groups"] if g["label"] == "OLD DESCRIPTION")
            self.assertEqual(old["months"][0],{0:1})
            self.assertEqual(old['hours'][24],1)

    def test_rejects_corruption_and_missing_coverage(self):
        for args in [
            dict(header=HEAD[::-1]), dict(extra=True), dict(summary="367 rows selected."),
            dict(edit=lambda d:d.pop(5)), dict(edit=lambda d:d.append(d[6])),
            dict(edit=lambda d:d.__setitem__(4,d[4].replace('20240105','20240230'))),
            dict(edit=lambda d:d.__setitem__(4,d[4].replace(',30,',',.7,'))),
            dict(edit=lambda d:d.__setitem__(4,d[4].replace('PROPERTY','"PROPERTY'))),
            dict(edit=lambda d:d.__setitem__(4,d[4].replace(',0900,',',1261,'))),
            dict(edit=lambda d:d.__setitem__(4,d[4]+',extra')),
        ]:
            with self.subTest(args=args), self.assertRaises(ValueError):
                parse(*self.fixture(**args))

    def test_gaps_and_modified_zip_never_replace_good_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder=Path(tmp)
            data,pin=self.fixture()
            content=data.getvalue()
            pin.update(bytes=len(content),sha256=hashlib.sha256(content).hexdigest())
            (folder/'2024.zip').write_bytes(content[:-1]+b'X')
            with self.assertRaisesRegex(ValueError,'Archive changed'):
                collect((pin,folder))
            dest=folder/'good.json'
            dest.write_text('good')
            with self.assertRaises(ValueError):
                refresh({'archives':[pin,{**pin,'year':2026}]},dest,folder)
            self.assertEqual(dest.read_text(),'good')

    def test_shipped_edition_and_catalogue_reconcile(self):
        manifest=json.loads((ROOT/'sources.json').read_text())
        shipped=json.loads((ROOT/'web/data/ledger.json').read_text())
        probe=json.loads((ROOT/'tool.json').read_text())['data_info']['probes'][0]
        self.assertEqual(manifest['checked'],shipped['checked'])
        self.assertEqual(shipped['checked'], probe['value'])
        self.assertEqual(shipped['count'],probe['count'])
        self.assertEqual(sum(a['rows'] for a in manifest['archives']),shipped['count'])
        self.assertEqual(len(shipped['years']),len(manifest['archives']))
        for pin,y in zip(manifest['archives'],shipped['years']):
            self.assertEqual(pin,{k:y[k] for k in pin})
            self.assertEqual(sum(y['files'].values()),pin['rows'])
            self.assertEqual(len(pin['sha256']),64)
            self.assertTrue(pin['url'].startswith('https://ckan0.cf.opendata.inter.prod-toronto.ca/'))
            self.assertEqual(set(y),set(pin)|{'files','groups','blankLines'})
            for g in y['groups']:
                self.assertEqual(set(g),{'code','label','hours','months'})
                self.assertNotIn('|',g['label'])
                self.assertTrue(all(type(n) is int and n>=0 for n in g['hours']))
                for month in g['months']:
                    self.assertTrue(all(f.isdecimal() and type(n) is int and n>0 for f,n in month.items()))


if __name__ == '__main__':
    unittest.main()
