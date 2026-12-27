# Як викласти гру на Firebase Hosting

Безкоштовний тариф Spark, картка не потрібна. Перший раз це займає близько 10 хвилин.

## Перший раз

1. Відкрийте https://console.firebase.google.com і створіть проєкт, наприклад `nova-costa`. Google Analytics можна вимкнути. Запишіть ID проєкту: він стане частиною адреси гри.
2. Встановіть Firebase CLI. Якщо є Node.js:

   ```
   npm install -g firebase-tools
   ```

   Якщо Node.js немає, завантажте програму для Windows зі сторінки https://firebase.google.com/docs/cli і запустіть її: відкриється вікно, де працює команда `firebase`.
3. Перейдіть у папку проєкту:

   ```
   cd /d D:\projects\newbank
   ```

   У PowerShell пишіть без `/d`.
4. Увійдіть в акаунт Google (відкриється браузер):

   ```
   firebase login
   ```

5. Прив'яжіть папку до свого проєкту. Оберіть його зі списку й назвіть `default`:

   ```
   firebase use --add
   ```

6. Викладіть гру:

   ```
   firebase deploy --only hosting
   ```

Наприкінці з'явиться адреса на зразок `https://ID-проєкту.web.app`. Її може відкрити кожен, хто має посилання.

`firebase init` запускати не треба: файл `firebase.json` уже готовий.

## Наступні рази

```
firebase deploy --only hosting
```

## Якщо щось не так

- **Викладено не ту версію:** у консолі Firebase, розділ Hosting, є історія версій, де можна повернути попередню.
- **Треба сховати гру:** `firebase hosting:disable`.
