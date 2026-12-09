// Icons render through src/ui/Icon.tsx; the real font-backed component is slow and noisy in tests.
jest.mock('@expo/vector-icons/Ionicons', () => {
  const { Text } = require('react-native');
  const Ionicons = ({ name, size, color }) => <Text testID={`icon-${name}`} style={{ fontSize: size, color }} />;
  Ionicons.font = { ionicons: 0 };
  return { __esModule: true, default: Ionicons };
});

// Screens and sheets read the insets without a SafeAreaProvider in most tests: zero insets unless a test provides some.
jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  const { useContext } = require('react');
  return {
    ...actual,
    useSafeAreaInsets: () => useContext(actual.SafeAreaInsetsContext) ?? { top: 0, right: 0, bottom: 0, left: 0 },
  };
});

// Native keyboard handling: the library's own mock (KeyboardAwareScrollView becomes a plain ScrollView).
jest.mock('react-native-keyboard-controller', () => require('react-native-keyboard-controller/jest'));
