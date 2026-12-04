// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const reactNative = require('eslint-plugin-react-native');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.expo/*'],
  },
  {
    plugins: { 'react-native': reactNative },
    rules: {
      'react-native/no-raw-text': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='allowFontScaling'][value.expression.value=false]",
          message: 'allowFontScaling={false} yasak (erisilebilirlik).',
        },
        // react-native/no-raw-text <Text> icindeki ham metne izin verir; metin tr.json'dan gelmeli.
        {
          selector: 'JSXElement > JSXText[value=/\\S/]',
          message: "Arayuz metni koda gomulmez; t('...') kullan.",
        },
        {
          selector: "JSXElement > JSXExpressionContainer > Literal[value=/[\\p{L}\\p{N}]/u]",
          message: "Arayuz metni koda gomulmez; t('...') kullan.",
        },
      ],
    },
  },
]);
