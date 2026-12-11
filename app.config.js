// Adds the values that come from the build's environment: the Android build number.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    versionCode: Number(process.env.VERSION_CODE || config.android.versionCode || 1),
  },
});
