"""Inspect availability and schemas of official public downloads, with no credentials."""
import csv
import io
import socket
import urllib.request
import zipfile
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from scripts.source_refresh import NoRedirect

def inspect(url):
    try:
        client=urllib.request.build_opener(NoRedirect())
        client.addheaders=[("User-Agent","YelskyResearch/1.0")]
        with client.open(url,timeout=30) as f:
            data=f.read(2000000)
            print(url,f.status,f.headers.get_content_type(),len(data))
        if url.endswith(".xlsx"):
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                ns='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
                strings=[''.join(e.itertext()) for e in ET.fromstring(z.read('xl/sharedStrings.xml'))]
                rows=ET.fromstring(z.read('xl/worksheets/sheet1.xml')).findall('.//'+ns+'row')
                for row in (rows[:7]+rows[-10:]):
                    print("Workbook",[(c.get("r"),strings[int(c.findtext(ns+'v'))][:50] if c.get('t')=='s' else c.findtext(ns+'v')) for c in list(row)[:3]])
        if "csv.php" in url:
            rows=list(csv.reader(io.StringIO(data.decode())))
            print("Electricity",[(x[0],x[-2][:60],x[-1][:40]) for x in rows if len(x)==6 and x[1]=='202501'][:10])
    except Exception as ex:
        print(url,type(ex).__name__,getattr(ex,'code',None))

if __name__=="__main__":
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(inspect,[
            "https://www.eia.gov/electricity/monthly/xls/table_5_03.xlsx",
            "https://www.eia.gov/totalenergy/data/browser/csv.php?tbl=T09.08",
            "https://api.worldbank.org/v2/country/all/indicator/TX.VAL.MRCH.CD.WT?source=2&date=2016:2025&format=json&per_page=5000",
            "https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=epmt_5_03"]))
    try:
        with socket.create_connection(("153.44.253.27",5631),timeout=10) as s:
            print("Kystverket AIS",b'!AIVDM' in s.recv(4096))
    except OSError as ex:
        print("Kystverket",type(ex).__name__)
