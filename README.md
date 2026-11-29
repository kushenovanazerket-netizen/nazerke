# ErAi Studio

Локальное веб-приложение для производства faceless YouTube-видео (Shorts и длинные 5–15 мин).

**Стек:** Next.js (App Router) · TypeScript · Tailwind · SQLite через Prisma · ffmpeg.

## Запуск

```bash
npm install          # ставит зависимости и генерирует Prisma Client
cp .env.example .env.local   # вставьте свои ключи
npm run dev          # создаёт/обновляет базу и запускает http://localhost:3000
```

- База: `prisma/erai.db` (создаётся автоматически, в git не попадает).
- Файлы проектов: `projects/<id>/audio`, `projects/<id>/images`, позже `final.mp4`.
- Фоновая музыка: положите mp3 в папку `music/`.
- Ключи (`ANTHROPIC_API_KEY`, `ELEVENLABS_API_KEY`, `FAL_KEY`) — только в `.env.local`.

### ffmpeg

Нужен для рендера (этап 5). Проверить: `ffmpeg -version` или страница «Настройки».

- Windows: `winget install Gyan.FFmpeg`
- macOS: `brew install ffmpeg`
- Linux: `sudo apt install ffmpeg`

## Этапы

1. ✅ Каркас: боковое меню, создание/открытие/редактирование/удаление проектов в SQLite
2. ✅ AI-сценарист: чат с Claude Sonnet 5.5 (стриминг, история чатов), сценарий в JSON, «Разбери референс», «Применить к сценам проекта»
3. ✅ Сцены (редактирование, перетаскивание) и таймлайн; персонажи канала Ер и Ай, стиль Survival story по умолчанию
4. ✅ Очередь генерации: озвучка ElevenLabs и картинки fal.ai Flux, по 2 параллельных запроса, автоповтор, подгонка длительности сцены под аудио
5. ✅ Рендер: ffmpeg, Ken Burns, плавные переходы, музыка из /music с приглушением под голос, субтитры; итог projects/<id>/final.mp4 и «Открыть папку»
6. ✅ Оформление: 3 варианта названия, описания, тегов и промпта превью от Claude; экспорт сценария в .txt
