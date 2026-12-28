"""Small Russian MIDI practice set from LMD Chords (see SOURCES.md)."""
import json
from pathlib import Path
import duckdb

titles = {
  'Dozhdi pistoleti': ('Звери', 'Дожди-пистолеты'),
  'S Novym Godom_ Kroshka! / Happy New Year_ Baby!': ('Мумий Тролль', 'С Новым годом, крошка!'),
  'Ti uzhe daleko': ('Reflex', 'Ты уже далеко'),
  'Dva slova': ('Reflex', 'Два слова'),
  'Sluchaino': ('Reflex', 'Случайно'),
  "Skol'ko let skol'ko zim": ('Reflex', 'Сколько лет, сколько зим'),
  'Soiti s uma 2000': ('Reflex', 'Сойти с ума'),
  'Kak zvezda': ('Блестящие', 'Как звезда'),
  'Sladko (Pop Edit)': ('Serebro', 'Сладко (Pop Edit)'),
  'Ne govori - akusticheskaya': ('Света', 'Не говори (акустика)'),
  'Ya ne znau': ('Света', 'Я не знаю'),
  'Zagorelie': ('Света', 'Загорелые'),
  "Serdtse moe - Neomaster Dj's remix (Neomaster DJ's Remix)": ('Света', 'Сердце моё (Neomaster Remix)'),
}
result = []
query = """SELECT title, artist, track_id, chords FROM 'qa-output/sources/lmd.parquet'
           WHERE artist IN ('Zveri','Mumiy Troll','Serebro','Blestyaschie','Reflex','Sveta')"""
for name, original, code, chords in duckdb.sql(query).fetchall():
    if name not in titles:
        continue
    artist, title = titles[name]
    times = [round(x,3) for x in chords['timestamp']]
    assert chords['symbol'][-1] == 'N' and len(times) == len(chords['symbol'])
    lab = []
    for t, end, symbol in zip(times,times[1:],chords['symbol']):
        assert end > t
        if symbol != 'N':
            lab.append(f'{t} {end} {symbol}')
    result.append(dict(id=code,artist=artist,title=title,sourceTitle=name,sourceArtist=original,
                       duration=times[-1],lab='\n'.join(lab)))
assert len(result) == len(titles)
result.sort(key=lambda e:list(titles).index(e['sourceTitle']))
Path('src/lmd.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
