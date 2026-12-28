import { writeFileSync, mkdirSync } from 'node:fs';
import { tracks } from '../src/timed.js';
import { lookup } from '../net/routes.js';
import { validate, backup } from '../src/store.js';
import { timing, chart } from '../src/music.js';
const songs = [];
for (const [id, [slug]] of Object.entries(tracks)) {
  const { song, checked } = await lookup('ig', 'song', id);
  const item = validate({
    ...song,
    web: { provider: 'ig', id, checked },
    id: 'ig-' + slug,
    created: Date.now(),
    cover: songs.length % 5,
    shift: 0,
    zoom: 0,
    offset: 0,
    bpm: song.bpm || 90,
    fav: false,
  });
  const track = timing(item, chart(item.body));
  if (!track.exact || !track.matched || !song.cueMap) throw Error('Проверьте разметку ' + slug);
  console.log(id, track.events.length);
  songs.push(item);
}
const zip = await backup(songs);
mkdirSync('private', { recursive: true });
writeFileSync('private/Лады — русский рок.zip', new Uint8Array(await zip.arrayBuffer()));
