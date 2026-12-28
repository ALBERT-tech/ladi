export const tracks = {
  'кино/группа-крови': ['gruppa-krovi', 284],
  'сплин/выхода-нет': ['vyhoda-net', 227.65],
  'ддт/что-такое-осень': ['chto-takoe-osen', 297.7],
  'кино/звезда-по-имени-солнце': ['zvezda-po-imeni-solnce', 225.66],
  'король-и-шут/проклятый-старый-дом': ['proklyatyj-staryj-dom', 257.04],
  'жуки/батарейка': ['batarejka', 227],
  'ария/беспечный-ангел': ['bespechnyj-angel', 238.32],
  'кино/перемен': ['peremen', 292.6],
  'ддт/просвистела': ['ddt-prosvistela', 222.04],
};
export const timedURL = (id) => 'https://xn--80aahsbi1ccix.xn--p1ai/karaoke/' + tracks[id][0] + '.json';
