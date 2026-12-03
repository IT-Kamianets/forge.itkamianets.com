# FORGE

Hybrid mobile diet-tracking application built with Angular 22 and Capacitor 8.

## Features

- Food diary (hourly timeline or customizable meal groups, daily notes, calendar view)
- Offline USDA food database (English & Ukrainian), Open Food Facts search & barcode scanner, custom foods and recipes
- Adaptive energy expenditure (Kalman filter) and macro/micronutrient targets
- Bodyweight trend, scale weigh-ins, body fat (US Navy / visual / manual), body measurements, and progress photos
- Light/dark theme and English/Ukrainian localization
- Local on-device storage with JSON backup export/import

## Development server

```bash
npm install
npm start
```

Open `http://localhost:4200/` in your browser.

## Building

```bash
npm run build
```

Production build outputs to `dist/diet-app/browser`.

## Running unit tests

```bash
npm test -- --watch=false
```

## Android (Capacitor)

```bash
npm run build
npx cap add android
npx cap sync android
```
