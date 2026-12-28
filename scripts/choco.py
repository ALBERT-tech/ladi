"""Build a compact offline catalogue from ChoCo v1.0.0, using audio in seconds only."""
import base64
import collections
import csv
import io
import json
from pathlib import Path
import zipfile
import zlib

corpora = {'isophonics', 'uspop2002', 'billboard', 'robbie-williams', 'rwc-pop'}
rows, labels, seen = [], {}, set()
skipped = collections.Counter()

def varint(value):
    out = bytearray()
    while value >= 128:
        out.append((value & 127) | 128)
        value >>= 7
    out.append(value)
    return out

def encode(events):
    raw = bytearray()
    previous = 0
    for start, end, label in events:
        for i in [start - previous, end - start, labels.setdefault(label, len(labels))]:
            raw.extend(varint(i))
        previous = end
    codec = zlib.compressobj(9, wbits=-15)
    return base64.b64encode(codec.compress(raw) + codec.flush()).decode()

with zipfile.ZipFile('qa-output/sources/choco-release.zip') as archive:
    reader = io.TextIOWrapper(archive.open('v1.0.0/meta.csv'), encoding='utf-8-sig')
    for r in csv.DictReader(reader):
        key = r['id']
        if r['type'] != 'audio' or key.split('_')[0] not in corpora:
            continue
        data = json.loads(archive.read('v1.0.0/jams/'+key+'.jams'))
        [layer] = [e for e in data['annotations'] if e['namespace'] in {'chord', 'chord_harte'}]
        artist, title, album = (r[x].strip() for x in ('performers', 'title', 'release'))
        duration = float(r['duration'])
        previous, events = 0, []
        for v in layer['data']:
            start = round(1000 * v['time'])
            end = round(1000 * (v['time'] + v['duration']))
            if not previous <= start < end <= 3600000:
                skipped['invalid time'] += 1
                break
            previous = end
            chord = v['value']
            if chord not in {'N', 'X'}:
                if events and events[-1][1:] == (start, chord):
                    events[-1] = (events[-1][0], end, chord)
                else:
                    events.append((start, end, chord))
        else:
            if len(events)<2 or abs(duration - previous/1000)>2:
                skipped['length'] += 1
                continue
            fingerprint = (artist.casefold(), title.casefold(), tuple(events))
            if fingerprint in seen:
                skipped['duplicate'] += 1
                continue
            seen.add(fingerprint)
            rows.append([key, title, artist, album, round(duration,3), encode(events)])

assert len(rows)>1250
print(len(rows), skipped, collections.Counter(x[0].split('_')[0] for x in rows))
Path('src/choco.json').write_text(json.dumps({'labels':list(labels),'data':rows},ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
