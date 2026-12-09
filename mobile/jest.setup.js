// Icons render through src/ui/Icon.tsx; the real font-backed component is slow and noisy in tests.
jest.mock('@expo/vector-icons/Ionicons', () => {
  const { Text } = require('react-native');
  const Ionicons = ({ name, size, color }) => <Text testID={`icon-${name}`} style={{ fontSize: size, color }} />;
  Ionicons.font = { ionicons: 0 };
  return { __esModule: true, default: Ionicons };
});
