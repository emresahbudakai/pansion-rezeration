import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { phoneProblem } from './phone';

/**
 * Live check of a phone field. A number that cannot exist shows its error at once; a short one only once the
 * field is left (it may still be typed), and from then on it stays shown while editing until the number is valid.
 * `problem` is set either way, so saving can be blocked.
 */
export function usePhoneCheck(phone: string, countryCode: string) {
  const { t } = useTranslation();
  const [left, setLeft] = useState(false);
  const problem = phoneProblem(phone, countryCode);
  // A valid number starts over: a later short one waits for the field to be left again.
  if (problem === null && left) setLeft(false);
  const shown = problem === 'invalid' || (problem === 'tooShort' && left);
  return {
    problem,
    error: shown ? t(problem === 'invalid' ? 'stays.phoneInvalid' : 'stays.phoneTooShort') : undefined,
    onBlur: () => setLeft(true),
  };
}
