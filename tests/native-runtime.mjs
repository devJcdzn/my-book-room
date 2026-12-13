// Node tests exercise data flows, not native rendering. The theme only needs these constants.
import Module from 'node:module';

const load = Module._load;
const reactNative = {
  Platform: { OS: 'test', select: (values) => values.default },
  StyleSheet: { hairlineWidth: 1 },
  Share: { sharedAction: 'sharedAction', share: async () => ({ action: 'sharedAction' }) },
  // Optional RN getters must never be evaluated when sharing a file or text.
  get PushNotificationIOS() { throw new Error('Optional native notification module is unavailable'); },
};
Module._load = function (specifier, ...args) {
  if (specifier === 'react-native') {
    return reactNative;
  }
  if (specifier === 'expo-application') {
    return { getInstallReferrerAsync: async () => '' };
  }
  if (specifier === 'expo-linking') {
    return { getInitialURL: async () => null };
  }
  return load.call(this, specifier, ...args);
};
