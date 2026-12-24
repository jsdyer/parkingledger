import json
import tempfile
import unittest
from pathlib import Path
from scripts import vancouver as v


class VancouverTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        base = v.ROOT / 'web' / ('vancouver-' + v.CONFIG['captured'])
        cls.d = json.loads(base.with_suffix('.json').read_text())
        cls.chunks = {int(p.stem):json.loads(p.read_text()) for p in base.glob('*.json')}

    def test_reconcile_all_months_and_offences(self):
        self.assertEqual(self.d['sources'],v.CONFIG['sources'])
        v.validate(self.d, self.chunks)
        self.assertEqual(2472917,sum(self.d['totals'][str(y)] for y in range(2020,2026)))
        self.assertEqual(357691,self.d['totals']['2026'])
        self.assertEqual(13650,len(self.d['blocks']))

    def test_worked_examples(self):
        for rank, street, block, count in [(0,'RICHARDS ST',800,17625),(1,'CANADA PLACE',900,5961)]:
            i = self.d['leaders']['2025'][rank]
            actual, number, bucket = self.d['blocks'][i]
            self.assertEqual((street, block),(actual, number))
            self.assertEqual(count,sum(self.chunks[bucket][str(i)]['2025'][0]))

    def test_corrupt_source(self):
        with tempfile.TemporaryDirectory() as temp:
            bad = Path(temp)/'bad.csv'
            bad.write_text('header')
            with self.assertRaisesRegex(ValueError,'Unexpected download'):
                v.aggregate([bad],v.CONFIG)
