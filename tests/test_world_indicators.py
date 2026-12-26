import unittest
from scripts.world_indicators import TODAY, INDICATORS, normalize


class WorldIndicators(unittest.TestCase):
    def setUp(self):
        self.code = INDICATORS[0]
        self.meta = dict(sourceid="2",page=1,pages=1,total=1,lastupdated=TODAY.isoformat())
        self.row = dict(countryiso3code="USA",country={"value":"United States"},indicator={"id":self.code},
                        date=str(TODAY.year-1),value=0)

    def test_keep_zero_and_missing_drop_unrelated_fields(self):
        for value in (None,0,156.4):
            meta, rows = normalize([{**self.meta,"total":2},[dict(self.row,extra=True,value=value),
                                  dict(self.row,countryiso3code="CAN")]],self.code)
            self.assertEqual(meta["total"],2)
            self.assertEqual(rows[0],dict(self.row,value=value))

    def test_reject_other_sources_truncated_and_future(self):
        for fields in (dict(page=2),dict(pages=2),dict(total=4),dict(lastupdated="2099-01-01"),dict(sourceid="1")):
            with self.assertRaises(ValueError):
                normalize([{**self.meta,**fields},[self.row]],self.code)

    def test_reject_wrong_identity_period_and_values(self):
        for fields in (dict(indicator={"id":INDICATORS[1]}), dict(date=str(TODAY.year)),dict(value=True),
                       dict(value=float("nan")),dict(value=-1),dict(value=None)):
            with self.assertRaises(ValueError):
                normalize([self.meta,[{**self.row,**fields}]],self.code)
        with self.assertRaises(ValueError):
            normalize([dict(self.meta,total=2),[self.row,self.row]],self.code)

    def test_official_csv_fallback(self):
        from scripts.world_indicators import from_csv
        from zipfile import ZipFile
        import io
        buffer = io.BytesIO()
        with ZipFile(buffer,"w") as z:
            years = ",".join(str(n) for n in range(TODAY.year-10,TODAY.year))
            z.writestr("API_"+self.code+"_DS2.csv",
                       f"Data Source,World Development Indicators\n\nLast Updated Date,{TODAY.isoformat()}\n\n"
                       "Country Name,Country Code,Indicator Name,Indicator Code,"+years+"\n"
                       "Canada,CAN,Exports,"+self.code+",1,2,3,4,5,6,7,8,9,\n")
        _, rows = from_csv(buffer.getvalue(),self.code)
        self.assertEqual(len(rows),10)
        self.assertIsNone(rows[-1]["value"])
        with self.assertRaises(ValueError):
            from_csv(buffer.getvalue(),INDICATORS[1])
