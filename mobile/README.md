# HealthMate AI — Mobile (Android)

Android companion for the HealthMate AI wellness platform. Shares the same backend, authentication, MongoDB database, and AI services as the web app.

## Tech stack
- React Native + Expo SDK 52
- Expo Router (file-based navigation)
- TypeScript, NativeWind (Tailwind)
- TanStack Query, Zustand, Axios
- Expo Notifications, SecureStore, Speech
- Reanimated, SVG
- EAS Build for Android

## Prerequisites
- Node.js 22+
- The HealthMate AI backend running (the Next.js app in `../frontend`)

## Setup
```bash
cd mobile
npm install
cp .env.example .env
# Edit .env to point BACKEND_URL at your running backend.
# Android emulator: http://10.0.2.2:3000
# Physical device: http://<your-computer-ip>:3000
```

## Run
```bash
# Start Expo dev server
npx expo start

# Open on Android emulator / device
npx expo start --android
```

A development build is required for screen-time (Usage Access) and notifications. Build with EAS:
```bash
npx eas build --platform android --profile preview
```

## Permissions (Android)
- RECORD_AUDIO — voice assistant
- POST_NOTIFICATIONS — reminders
- PACKAGE_USAGE_STATS — screen time (Usage Access, granted in Android settings)
- FOREGROUND_SERVICE / WAKE_LOCK / VIBRATE — background reminders

Permissions are explained before requesting; audio is never continuously recorded.

## Screens
Splash → Onboarding → Auth → Wellness setup → Dashboard (tabs: Home, Health, AI Assistant, Insights, Profile) + module screens (Water, Screen time, Eye care, Activity, Sleep, Meals, Reminders, Settings).

## Backend
Same `/api/v1` REST API as the web app: auth, dashboard, water, screen-time, eye-care, activity, sleep, meals, reminders, insights, AI chat/voice.

## EAS release build
```bash
npx eas build --platform android --profile production   # produces .aab for Play Store
npx eas submit --platform android
```
