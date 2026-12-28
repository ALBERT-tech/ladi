import { shapes } from './music.js';
import {
  Plus,
  Minus,
  Search,
  Library,
  Heart,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronsDown,
  SlidersHorizontal,
  Pencil,
  Maximize2,
  Minimize2,
  Ellipsis,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  ArrowDown,
  ArrowUp,
  ArrowDownToLine,
  HardDriveDownload,
  Trash2,
  Upload,
  FileMusic,
  Music2,
  Menu,
  FolderOpen,
  CloudCheck,
  CloudOff,
  Info,
  ListMusic,
  Timer,
  Download,
  Guitar,
  X,
  FileInput,
  FileDown,
  AudioLines,
  Repeat,
  RotateCcw,
  Settings2,
  BookOpen,
  SquarePen,
  Save,
  RefreshCw,
  CircleHelp,
  MousePointerClick,
  HardDrive,
  Smartphone,
  WifiOff,
  Folder,
  KeyboardMusic,
  Headphones,
  PanelRight,
  FileText,
  CircleUserRound,
  Clock3,
} from 'lucide';
const icons = {
  Plus,
  Minus,
  Search,
  Library,
  Heart,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronsDown,
  SlidersHorizontal,
  Pencil,
  Maximize2,
  Minimize2,
  Ellipsis,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  ArrowDown,
  ArrowUp,
  ArrowDownToLine,
  HardDriveDownload,
  Trash2,
  Upload,
  FileMusic,
  Music2,
  Menu,
  FolderOpen,
  CloudCheck,
  CloudOff,
  Info,
  ListMusic,
  Timer,
  Download,
  Guitar,
  X,
  FileInput,
  FileDown,
  AudioLines,
  Repeat,
  RotateCcw,
  Settings2,
  BookOpen,
  SquarePen,
  Save,
  RefreshCw,
  CircleHelp,
  MousePointerClick,
  HardDrive,
  Smartphone,
  WifiOff,
  Folder,
  KeyboardMusic,
  Headphones,
  PanelRight,
  FileText,
  CircleUserRound,
  Clock3,
};
export function icon(name, size = 20, cls = '') {
  return (
    '<svg aria-hidden="true" class="icon ' +
    cls +
    '" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' +
    icons[name]
      .map(
        ([el, attr]) =>
          '<' +
          el +
          ' ' +
          Object.entries(attr)
            .map(([k, v]) => k + '="' + v + '"')
            .join(' ') +
          '/>',
      )
      .join('') +
    '</svg>'
  );
}
export const esc = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
export function diagram(chord, variant = 0) {
  const p = shapes(chord)[variant];
  if (!p) return '<div class="unknown">Нет схемы</div>';
  const { frets, fingers, baseFret, barres } = p;
  let lines = '',
    dots = '';
  for (let i = 0; i < 6; i++) {
    const x = 16 + i * 14,
      f = frets[i],
      y = f * 15 + 10;
    lines += '<path d="M' + x + ' 17.5v60"/>';
    if (f === 0)
      dots +=
        '<circle cx="' + x + '" cy="8" r="2.75" stroke="currentColor" stroke-width="1.35" fill="none"/>';
    else if (f < 0)
      dots +=
        '<path d="M' +
        (x - 2.6) +
        ' 5.4l5.2 5.2m0-5.2l-5.2 5.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>';
    else
      dots +=
        '<circle cx="' +
        x +
        '" cy="' +
        y +
        '" r="6.4"/><text x="' +
        x +
        '" y="' +
        (y + 3.1) +
        '" class="finger">' +
        (fingers[i] || '') +
        '</text>';
  }
  for (let i = 0; i <= 4; i++)
    lines +=
      '<path d="M16 ' +
      (17.5 + i * 15) +
      'h70" stroke-width="' +
      (!i && baseFret === 1 ? 3 : 1.15) +
      '"/>';
  for (const b of barres || []) {
    const left = frets.indexOf(b),
      right = frets.lastIndexOf(b);
    dots =
      '<rect rx="6" x="' +
      (10 + left * 14) +
      '" y="' +
      (b * 15 + 4) +
      '" width="' +
      (12 + 14 * (right - left)) +
      '" height="12"/>' +
      dots;
  }
  return (
    '<svg class="frets" viewBox="0 0 102 84" aria-hidden="true"><g fill="none" stroke="#868782" stroke-width="1.1">' +
    lines +
    '</g><g fill="currentColor">' +
    (baseFret > 1 ? '<text x="0" y="28" font-size="10">' + baseFret + '</text>' : '') +
    dots +
    '</g></svg>'
  );
}
function random(seed) {
  return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
}
const themes = [
  ['#fb7344', '#ffcb84', '#fff2c6', '#ea7740', '#be4931', '#743133', '#312536', '#1d2331'],
  ['#637e9a', '#f0b184', '#ffeac7', '#7e7e8d', '#555c76', '#304359', '#1f2c46', '#101d30'],
  ['#a7c7b5', '#ffe7ac', '#fffae2', '#93a888', '#6f9171', '#366557', '#224337', '#133632'],
  ['#ebae56', '#f9d79c', '#fffae0', '#c78549', '#a9643e', '#724236', '#493633', '#242a2c'],
  ['#252653', '#d69290', '#ffe6c1', '#82678a', '#57547e', '#3c365c', '#282742', '#171934'],
];
export function coverImage(n) {
  const [sky, haze, sun, far, mid, near, dark, ink] = themes[n % 5],
    r = random(13 + n * 130);
  const tree = (x, y, h, c) =>
    '<path fill="' +
    c +
    '" transform="translate(' +
    x +
    ' ' +
    y +
    ') scale(' +
    h / 100 +
    ')" d="M0 -100l6 29 -2 -1 8 21 -4 -2 9 21 -7 -3 12 23 -18 -4 0 18h-8v-18l-17 4 11-22 -7 2 9-22 -5 3 10-24 -4 4Z"/>';
  function ridge(col, points) {
    let d = 'M-1 240';
    for (let i = 0; i <= 240; i += 2) {
      const t = (i / 240) * (points.length - 1),
        j = Math.floor(t),
        y = points[j] + ((points[j + 1] || points[j]) - points[j]) * (t - j);
      d += 'L' + i + ' ' + Math.round(y + r() * 3);
    }
    return '<path d="' + d + 'V240Z" fill="' + col + '"/>';
  }
  let picture =
    '<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="' +
    sky +
    '"/><stop offset="1" stop-color="' +
    haze +
    '"/></linearGradient><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="3" stitchTiles="stitch"/></filter></defs><rect width="240" height="240" fill="url(#sky)"/>';
  const sx = [156, 82, 150, 110, 162][n % 5];
  picture +=
    '<circle cx="' +
    sx +
    '" cy="' +
    (n === 4 ? 54 : 91) +
    '" r="' +
    (n === 4 ? 26 : 44) +
    '" fill="' +
    sun +
    '"/>';
  if (n === 4)
    for (let j = 0; j < 68; j++)
      picture +=
        '<circle fill="white" opacity=".8" cx="' +
        r() * 240 +
        '" cy="' +
        r() * 95 +
        '" r="' +
        r() +
        '"/>';
  for (let j = 0; j < 10; j++)
    picture +=
      '<ellipse cx="' +
      r() * 240 +
      '" cy="' +
      (42 + r() * 68) +
      '" rx="' +
      (6 + r() * 50) +
      '" ry="' +
      (0.8 + r() * 2) +
      '" fill="' +
      sun +
      '" opacity=".22"/>';
  picture +=
    ridge(far, [98, 85, 96, 79, 107, 93, 110, 105, 98, 94, 83, 98, 91]) +
    ridge(mid, [83, 98, 119, 107, 126, 133, 117, 127, 103, 114, 94]) +
    ridge(near, n % 2 ? [100, 136, 157, 153, 149, 122, 107] : [121, 130, 148, 142, 161, 142, 129, 114]);
  if (n === 1 || n === 4) {
    picture += '<path fill="' + sky + '" d="M0 155h240v85H0z"/>';
    for (let i = 0; i < 32; i++)
      picture +=
        '<path stroke="' +
        sun +
        '" opacity=".6" d="M' +
        (sx - 30 + r() * 42) +
        ' ' +
        (157 + r() * 66) +
        'h' +
        r() * 22 +
        '"/>';
  }
  const y = (x) => 172 + Math.sin(((x + 10) / 240) * Math.PI) * 42 + (x - 120) * 0.1;
  picture += ridge(dark, [144, 171, 184, 199, 210, 210, 201, 187]);
  for (let i = 0; i < 93; i++) {
    let x = r() * 240;
    picture += tree(x, y(x), 7 + r() * 40, dark);
  }
  picture += ridge(ink, [169, 190, 204, 217, 225, 222, 210, 182]);
  for (let i = 0; i < 55; i++) {
    let x = r() * 240;
    picture += tree(x, y(x) + 30, 12 + r() * 37, ink);
  }
  picture +=
    tree(17, 214, 129, ink) +
    tree(42, 229, 103, ink) +
    tree(229, 219, 94, ink) +
    tree(211, 224, 69, ink);
  if (n !== 4)
    picture +=
      '<path stroke="' +
      ink +
      '" fill="none" stroke-width="2.8" stroke-linecap="round" d="M51 58q7 -1 11 5q2 -7 11 -9m6 -15q6 0 9 5q2 -5 9 -7m-12 30q4 -2 8 3q2 -5 7 -6"/>';
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="0 0 240 240">' +
    picture +
    '<rect width="240" height="240" filter="url(#grain)" opacity=".15" style="mix-blend-mode:overlay"/></svg>'
  );
}
const art = themes.map(
  (_, n) => 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(coverImage(n)),
);
export const cover = (s, cls = '') =>
  '<img alt="" class="cover ' + cls + '" src="' + art[s.cover % 5] + '">';
