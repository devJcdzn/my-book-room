module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    ["expo-build-properties", {
      ios: {
        enableSceneSupport: true,
      },
    }],
    // Development-only fallback for cold launches from widgets and other app links.
    ...(process.env.NOOKLY_DEV_SERVER_URL ? [["expo-dev-client", {
      defaultLaunchURL: process.env.NOOKLY_DEV_SERVER_URL,
    }]] : []),
  ],
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON || './google-services.json',
  },
});
