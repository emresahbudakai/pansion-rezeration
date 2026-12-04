import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import tr from './tr.json';

const i18n = createInstance();

void i18n.use(initReactI18next).init({
  lng: 'tr',
  fallbackLng: 'tr',
  resources: { tr: { translation: tr } },
  interpolation: { escapeValue: false },
});

export default i18n;
