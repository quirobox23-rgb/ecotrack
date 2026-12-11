// Adds the values that must not live in the repository (they come from the
// build's environment): the Google Maps key and the Android build number.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    versionCode: Number(process.env.VERSION_CODE || config.android.versionCode || 1),
    config: {
      ...(config.android.config || {}),
      googleMaps: { apiKey: process.env.GOOGLE_MAPS_API_KEY || '' },
    },
  },
});
