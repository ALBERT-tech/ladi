const songs = [
  [
    'Тёплый ветер',
    'Лады',
    'Am',
    92,
    `{c: Куплет 1}
[Am]Тёплый ветер [F]тронет провода,
[C]Солнце сядет [G]где-то за рекой.
[Am]Мы с тобой за[F]будем города,
[C]Заберём ги[G]тару с собой.

{c: Припев}
[F]По дорогам, [G]по следам,
[C]Где горит за[Am]кат вдали.
[F]Пусть сегодня [G]светят нам
[C]Все огни боль[Am]шой земли.

{c: Куплет 2}
[Am]По тропинке [F]мимо сонных елей,
[C]Мимо окон [G]с жёлтым огоньком.
[Am]Сколько песен [F]мы ещё не спели,
[C]Сколько песен [G]мы ещё споём.

{c: Припев}
[F]По дорогам, [G]по следам,
[C]Где горит за[Am]кат вдали.
[F]Пусть сегодня [G]светят нам
[C]Все огни боль[Am]шой земли.`,
  ],
  [
    'House of the Rising Sun',
    'Traditional',
    'Am',
    78,
    `{c: Verse 1}
[Am]There is a [C]house in [D]New Or[F]leans,
They [Am]call the [C]Rising [E]Sun.
And it's [Am]been the [C]ruin of [D]many a poor [F]girl,
And [Am]me, oh [E]God, I'm [Am]one.

{c: Verse 2}
My [Am]mother [C]was a [D]tai[F]lor,
She [Am]sewed my [C]new blue [E]jeans.
My [Am]father [C]was a [D]gambling [F]man,
[Am]Down in [E]New Or[Am]leans.`,
  ],
  [
    'Коробейники',
    'Русская народная',
    'Am',
    110,
    `{c: Куплет 1}
[Am]Ой, полна, полна коро[E7]бушка,
[E7]Есть и ситцы и пар[Am]ча.
[Dm]Пожалей, душа-за[Am]знобушка,
[E7]Молодецкого пле[Am]ча.

{c: Куплет 2}
[Am]Выйду, выйду в рожь вы[E7]сокую,
[E7]Там до ночки погля[Am]жу,
[Dm]А завижу черно[Am]окую,
[E7]Все товары разло[Am]жу.`,
  ],
  [
    'Amazing Grace',
    'John Newton',
    'G',
    82,
    `{c: Verse 1}
A[G]mazing grace, how [C]sweet the [G]sound,
That [G]saved a wretch like [D]me.
I [G]once was lost, but [C]now am [G]found,
Was [Em]blind, but [D]now I [G]see.

{c: Verse 2}
'Twas [G]grace that taught my [C]heart to [G]fear,
And [G]grace my fears re[D]lieved.
How [G]precious did that [C]grace ap[G]pear
The [Em]hour I [D]first be[G]lieved.`,
  ],
  [
    'Вечер у костра',
    'Лады',
    'Em',
    84,
    `{c: Куплет 1}
[Em]Над сосной заж[B7]глась звезда,
[Am]Дым растаял [Em]на ветру.
[Em]Мы вернёмся [B7]вновь сюда,
[Am]К тихой речке, [B7]к старому ко[Em]стру.

{c: Припев}
[C]Спой мне, [D]спой мне
[G]Песню о [Em]лете.
[C]Где-то [Am]дальше
[B7]Утро нас [Em]встретит.`,
  ],
];
export default songs.map(([title, artist, key, bpm, body], i) => ({
  id: 'demo' + i,
  title,
  artist,
  key,
  bpm,
  body,
  cover: i,
  fav: i === 0 || i === 3,
  shift: 0,
  zoom: 0,
  demo: true,
  offset: 0,
}));
