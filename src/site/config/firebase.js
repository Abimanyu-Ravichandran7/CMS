/**
 * Firebase Analytics for the public website only. The application (/app) and
 * the API do not use Firebase at all.
 *
 * Configured from VITE_FIREBASE_* at build time; without an API key, app id
 * and measurement id, analytics is simply off. Nothing is hardcoded here. The
 * Firebase SDK is loaded lazily, so it never delays a page.
 */
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

export const analyticsEnabled = Boolean(config.apiKey && config.appId && config.measurementId);

/** Resolves to the Analytics instance, or null when analytics is off or unsupported. */
export const analyticsPromise =
  typeof window !== 'undefined' && analyticsEnabled
    ? (async () => {
        try {
          const [{ initializeApp, getApps, getApp }, { getAnalytics, isSupported }] = await Promise.all([
            import('firebase/app'),
            import('firebase/analytics'),
          ]);
          if (!(await isSupported())) return null;
          const app = getApps().length === 0 ? initializeApp(config) : getApp();
          return getAnalytics(app);
        } catch {
          return null;
        }
      })()
    : Promise.resolve(null);
