# Отклик

Учебный сервис поиска работы на React, Express и SQLite. Соискатели создают резюме и откликаются на вакансии, работодатели публикуют вакансии после проверки модератором.

## Структура

```text
frontend/
├── index.html              # Точка входа в интерфейс
└── src/
    ├── main.jsx            # Запускает React
    ├── App.jsx             # Выбирает страницу по адресу
    ├── pages/              # Вакансии, вход, регистрация и кабинеты
    ├── components/         # Карточки, формы, меню и таймеры
    ├── context/            # AuthContext.js хранит состояние сессии
    ├── hooks/              # useResource.js загружает и обновляет данные
    ├── api/                # client.js отправляет запросы серверу
    ├── assets/             # Логотип
    └── styles.css          # Оформление сайта
backend/
├── server.js               # Запускает сервер
├── app.js                  # Настраивает Express и подключает API
├── routes/                 # Связывает адреса API с обработчиками
├── middleware/             # Проверяет доступ и обрабатывает ошибки
├── controllers/            # Выполняет действия по запросам
├── services/               # Проверяет сроки откликов и создаёт модератора
├── config/                 # Настройки сервера, схема и обновления базы
├── utils/                  # Общие функции сервера
└── data/otklik.sqlite      # Локальная база, создаётся при первом запуске
shared/
└── jobMatching.mjs         # Считает баллы и сортирует вакансии
```

## Локальный запуск

Нужен Node.js 20.19 или новее. Из корня проекта в PowerShell:

```powershell
npm.cmd ci
Copy-Item backend/.env.example backend/.env
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Вставьте полученную строку в `JWT_SECRET` в файле `backend/.env`. Для создания модератора при запуске укажите `MODERATOR_EMAIL` и `MODERATOR_PASSWORD` (от 12 символов). Затем выполните `npm.cmd run dev` и откройте [localhost:5173](http://localhost:5173).
