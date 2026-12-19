"""Fixed EPO identity, untrusted XML, request budget and logging boundary."""
from contextlib import redirect_stdout
import io
import os
from pathlib import Path
import runpy
from unittest import TestCase, mock


class EPO(TestCase):
    def probe(self, xml):
        responses=[b'{"access_token":"sample-bearer"}',xml.encode()]
        def open_url(request,timeout):
            response=io.BytesIO(responses.pop(0))
            response.status=200
            return response
        output=io.StringIO()
        with mock.patch.dict(os.environ,dict(PROVIDER="EPO",API_CREDENTIAL="private",API_SECONDARY="private")), \
                mock.patch("urllib.request.build_opener") as builder, mock.patch("time.sleep"),redirect_stdout(output):
            client=builder.return_value
            client.open.side_effect=open_url
            try:
                runpy.run_path(str(Path(__file__).with_name("free_api_batch_3.py")))
                ok=True
            except SystemExit:
                ok=False
            self.assertEqual(client.open.call_count,2)
            request=client.open.call_args.args[0]
            self.assertEqual(request.full_url,"https://ops.epo.org/3.2/rest-services/published-data/publication/docdb/EP.1000000.A1/biblio")
            self.assertEqual(request.get_header("Authorization"),"Bearer sample-bearer")
        self.assertNotIn("sample-bearer",output.getvalue())
        self.assertNotIn("private",output.getvalue())
        return ok

    def test_bibliography(self):
        doc=('<exchange-document xmlns="urn:test" country="EP" doc-number="1000000" kind="A1">'
             '<bibliographic-data><publication-reference>private</publication-reference></bibliographic-data></exchange-document>')
        self.assertTrue(self.probe(doc))
        for invalid in [doc.replace('1000000','1000001'),doc.replace('A1','B1'),doc.replace('EP','US'),
                        doc.replace('publication-reference','other'),'<!DOCTYPE a>'+doc,'<a>'+doc+doc+'</a>']:
            self.assertFalse(self.probe(invalid))
