from io import BytesIO
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import uuid
import service as api


class TestLibrary(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        options = patch.multiple(api, ROOT=Path(temp.name), DATABASE=Path(temp.name)/"test.db",
                                 CLIENT_ID="demo", MIN_FREE=0)
        options.start()
        self.addCleanup(options.stop)
        api.initialize()

    def call(self, path, method="GET", token=None, data=None, headers=None, status=200):
        raw = api.encoded(data or {})
        env = dict(PATH_INFO=path, REQUEST_METHOD=method, HTTP_ORIGIN=api.ORIGIN,
                   CONTENT_TYPE="application/json", CONTENT_LENGTH=str(len(raw)),
                   **{"wsgi.input": BytesIO(raw)})
        if token:
            env["HTTP_AUTHORIZATION"] = "Bearer " + token
        env.update(headers or {})
        response = {}
        def start(line, fields):
            response.update(status=int(line.split()[0]), fields=dict(fields))
        content = b"".join(api.application(env, start))
        self.assertEqual(response["status"], status, content[:80])
        return (json.loads(content) if content else None), response["fields"]

    def login(self, owner):
        with patch.object(api, "request_yandex", side_effect=[{"access_token":"sample"},
                {"client_id":"demo","psuid":owner,"default_email":"reader@example.test"}]) as provider:
            info, _ = self.call("/session", "POST", data=dict(code="123", verifier="a"*43), status=201)
            self.assertIn("code_verifier=", provider.call_args_list[0].args[3])
            self.assertNotIn("sample", json.dumps(info))
            return info["token"]

    def test_isolation_and_revisions(self):
        a,b,c=self.login("player"),self.login("player"),self.login("other")
        x,h=self.call("/library",token=a)
        y,_=self.call("/library",token=c)
        self.assertNotEqual(x["id"],y["id"])
        self.assertEqual(x["id"], self.call("/library",token=b)[0]["id"])
        x["entries"].append(dict(id="s1",rev=str(uuid.uuid4()),song=dict(
            id="s1",artist="Band",title="Test",body="[Am]Text",key="Am")))
        pre={"HTTP_IF_MATCH":h["ETag"]}
        _,result=self.call("/library","PUT",a,x,pre,204)
        self.call("/library","PUT",b,x,pre,412)
        self.call("/library","PUT",c,x,pre,422)
        self.assertEqual(x, self.call("/library",token=b)[0])
        self.assertEqual(y, self.call("/library",token=c)[0])
        self.call("/library",token=b,headers={"HTTP_IF_NONE_MATCH":result["ETag"]},status=304)
        self.call("/session","DELETE",a,status=204)
        self.call("/library",token=a,status=401)
        self.assertEqual(x,self.call("/library",token=b)[0])

    def test_quotas_and_invalid_input(self):
        t=self.login("one")
        data,h=self.call("/library",token=t)
        pre={"HTTP_IF_MATCH":h["ETag"]}
        with patch.object(api,"MAX_TOTAL",0):
            self.call("/library","PUT",t,data,pre,507)
        with patch.object(api,"MAX_LIBRARY",2):
            self.call("/library","PUT",t,data,pre,413)
        self.call("/library","PUT",t,dict(data,entries=[{}]),pre,422)
        self.assertEqual(data,self.call("/library",token=t)[0])

    def test_session_origin_and_provider(self):
        self.call("/library",status=401)
        self.call("/config",headers={"HTTP_ORIGIN":"https://example.test"},status=403)
        self.call("/session","POST",data=dict(code="123"),status=400)
        with patch.object(api,"request_yandex",side_effect=[{"access_token":"mock"},
                                                           {"psuid":"one","client_id":"wrong"}]):
            self.call("/session","POST",data=dict(code="123",verifier="b"*43),status=401)
        t=self.login("one")
        with patch.object(api.time,"time",return_value=9_000_000_000):
            self.call("/library",token=t,status=401)
        _,headers=self.call("/library","OPTIONS",status=204)
        self.assertEqual(headers["Access-Control-Allow-Origin"],api.ORIGIN)
        with patch.object(api,"CLIENT_ID",""):
            self.call("/config",status=503)

if __name__=="__main__":
    unittest.main()
