"""Isolated test only. Use a disposable database and replace Yandex, never the API."""
import base64
import hashlib
from pathlib import Path
import sys
import tempfile
from urllib.parse import parse_qs
from wsgiref.simple_server import make_server, WSGIRequestHandler

sys.path.insert(0,str(Path(__file__).resolve().parents[1] / 'sync'))
import service


def provider(host,path,headers,body=None):
    if host=='oauth.yandex.ru':
        fields=parse_qs(body)
        challenge=base64.urlsafe_b64encode(hashlib.sha256(fields['code_verifier'][0].encode()).digest()).decode().rstrip('=')
        assert fields['code']==[challenge]
        return {'access_token':'test-only'}
    assert host=='login.yandex.ru' and headers['Authorization']=='OAuth test-only'
    return {'client_id':service.CLIENT_ID,'psuid':'example-id','default_email':'test@example.test'}


class Quiet(WSGIRequestHandler):
    def log_message(self, *args):
        pass


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as root:
        service.ROOT=Path(root)
        service.DATABASE=Path(root)/'sample.sqlite3'
        service.MIN_FREE=0
        service.CLIENT_ID='test-example-client'
        service.request_yandex=provider
        service.initialize()
        with make_server('127.0.0.1',0,service.application,handler_class=Quiet) as server:
            print(server.server_port,flush=True)
            server.serve_forever()
