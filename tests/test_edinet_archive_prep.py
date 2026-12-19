from io import BytesIO
from hashlib import sha256
import stat
import unittest
import warnings
import zipfile
from research.edinet_archive_prep import inspect_fixture_zip


def packed(entries, compression=zipfile.ZIP_STORED):
    b=BytesIO()
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", UserWarning)
        with zipfile.ZipFile(b,"w",compression=compression) as z:
            for name, data in entries:
                z.writestr(name,data)
    return b.getvalue()


class EdinetArchiveTests(unittest.TestCase):
    def test_manifest_hashes_and_sizes(self):
        raw=packed([("XBRL/PublicDoc/report.xbrl",b"fixture"),("report.csv",b"a,b")])
        m=inspect_fixture_zip(raw)
        self.assertEqual(m.archive_sha256,sha256(raw).hexdigest())
        self.assertEqual(m.expanded_bytes,10)
        self.assertEqual(m.members[0].sha256,sha256(b"fixture").hexdigest())

    def test_unsafe_names_and_nested_archives(self):
        for name in ("../a.xml","/a.xml","C:/a.xml","a/../b.xml",
                     "a\\b.xml","CON.xml","a./b.xml","inner.zip","payload.exe","xml"):
            with self.subTest(name=name),self.assertRaises(ValueError):
                inspect_fixture_zip(packed([(name,b"x")]))

    def test_duplicates_case_collision_and_prefix_collision(self):
        for names in (("a.xml","a.xml"),("A.XML","a.xml"),
                      ("a.xml","a.xml/b.csv"),("café.xml","cafe\u0301.xml")):
            with self.subTest(names=names),self.assertRaises(ValueError):
                inspect_fixture_zip(packed([(n,b"x") for n in names]))

    def test_symlink(self):
        info=zipfile.ZipInfo("link.xml")
        info.create_system=3
        info.external_attr=(stat.S_IFLNK|0o777)<<16
        with self.assertRaises(ValueError):
            inspect_fixture_zip(packed([(info,b"target.xml")]))

    def test_compression_limit_and_corrupt_crc(self):
        with self.assertRaises(ValueError):
            inspect_fixture_zip(packed([("a.xml",b"x"*200000)],zipfile.ZIP_DEFLATED))
        raw=packed([("a.xml",b"unique payload")])
        with self.assertRaises(ValueError):
            inspect_fixture_zip(raw.replace(b"unique payload",b"broken payload"))

    def test_rights_and_invalid_container(self):
        raw=packed([("a.xml",b"x")])
        with self.assertRaises(ValueError):
            inspect_fixture_zip(raw,rights="approved")
        for invalid in (b"not a zip",raw[:40],b"x"*8000001):
            with self.assertRaises(ValueError):
                inspect_fixture_zip(invalid)
