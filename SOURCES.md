# Источники данных

## Личные данные

Гостевой песенник работает без входа. Для синхронизации в веб-приложении используется [5apps Storage](https://5apps.com/storage) и [протокол remoteStorage](https://remotestorage.io/protocol). Ввод имени запускает проверку хранилища через WebFinger. Доступ запрашивается только для категории `ladi:rw`. Пароль пользователь вводит на сайте 5apps. Приложение принимает ответ OAuth с проверкой состояния запроса, убирает его из адресной строки и хранит разрешение в IndexedDB браузера до выхода.

В личной папке 5apps хранится `ladi/library.json`. Облачная копия включает тексты, аккорды, отметки избранного, настройки песен, разметку и версии изменений. Приложение не выполняет сквозное шифрование. Лимит копии в приложении составляет 24 МБ. Аудио и имена аудиофайлов в облачную копию не входят. ZIP и переносной HTML содержат записи и личный песенник без разрешения на доступ к 5apps.

Сайт и код остаются публичными. Библиотеки пользователей в репозиторий не отправляются. Данные разделены по аккаунтам, но сохранённые на устройстве копии доступны владельцу профиля браузера. Все сайты на одном origin используют общее хранилище браузера. Для самостоятельного размещения используйте доверенный HTTPS-домен.

## ChoCo v1.0.0

В «Ладах» используется часть [ChoCo v1.0.0](https://github.com/smashub/choco/releases/tag/v1.0.0). Авторы корпуса — Jacopo de Berardinis, Albert Meroño-Peñuela, Andrea Poltronieri и Valentina Presutti, 2023. Публикация _ChoCo: a Chord Corpus and a Data Transformation Workflow for Musical Harmony Knowledge Graphs_, Scientific Data 10, 641. Атрибуция исходных коллекций и ссылки на их авторов приведены в [описании ChoCo](https://github.com/smashub/choco#references).

Включены звуковые аннотации Isophonics, McGill Billboard, USPOP2002, Robbie Williams и RWC Pop. Данные в src/choco.json распространяются по [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Файлы JAMS преобразованы в таблицу времён и обозначений аккордов. Время округлено до миллисекунд, соседние совпадающие интервалы объединены, дубликаты отфильтрованы, паузы и неизвестные интервалы пропущены с сохранением времени. При импорте приложение формирует LAB. Идентификатор JAMS указан в названии файла разметки. Тексты и фонограммы в корпус приложения не входят.

## Обычные подборы

[Архив alexen/guitar](https://github.com/alexen/guitar/tree/e9a5ea15ac5cef41b82a93073097a8e87945c519/chords/all) — указатель на текстовые файлы. Сборка содержит названия и пути к отобранным подборам. Браузер загружает отдельный файл по выбору пользователя. Позиции аккордов и обозначения приводятся к виду ChordPro. Тексты и варианты могут содержать ошибки. Лицензия ChoCo на этот архив не распространяется.

## LMD Chords

Учебный набор src/lmd.json содержит 13 преобразованных MIDI-разметок из [LMD Chords](https://huggingface.co/datasets/ohollo/lmd_chords/tree/9f1aa57ca750efd2eebda902b2e9757167a7432f). Oliver Holloway, 2025, [DOI 10.57967/hf/4219](https://doi.org/10.57967/hf/4219). Исходный набор и эти 13 адаптаций распространяются по [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Добавлены русские названия, моменты начала преобразованы в интервалы LAB с округлением до миллисекунд, паузы оставлены пустыми. Идентификаторы исходных записей сохранены. Данные получены авторами корпуса с помощью Chordino из MIDI-версий. Длительности фонограмм могут отличаться.

- Colin Raffel, Learning-Based Methods for Comparing Sequences, with Applications to Audio-to-MIDI Alignment and Matching, 2016. [Lakh MIDI Dataset](https://colinraffel.com/projects/lmd/).
- Thierry Bertin-Mahieux, Daniel P. W. Ellis, Brian Whitman, Paul Lamere. The Million Song Dataset, ISMIR 2011.
- M. Mauch, S. Dixon. Approximate Note Transcription for the Improved Identification of Difficult Chords, ISMIR 2010. [Chord Extractor](https://github.com/ohollo/chord-extractor).
