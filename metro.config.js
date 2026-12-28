const { getDefaultConfig } = require('expo/metro-config');
const { withNativewind } = require('nativewind/metro');

const config = withNativewind(getDefaultConfig(__dirname), {
  // Tokens that change at runtime (see src/lib/theme.tsx) must not be inlined.
  inlineVariables: {
    exclude: ['--color-bg', '--color-surf', '--color-ink', '--color-muted', '--color-line', '--color-soft', '--color-accent'],
  },
});

// ponytail: react-native-css 3.1.0-rc.1 swaps `react-native` for a wrapper whose export list lacks
// `AssetRegistry`, so expo-asset (and every icon font) crashes. Give expo-asset the real module. Drop once fixed upstream.
const resolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  if (name === 'react-native' && /[\\/]node_modules[\\/]expo-asset[\\/]/.test(context.originModulePath)) {
    return context.resolveRequest({ ...context, resolveRequest: undefined }, name, platform);
  }
  return resolve(context, name, platform);
};

module.exports = config;
