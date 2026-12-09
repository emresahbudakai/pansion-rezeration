import { useTranslation } from 'react-i18next';
import { ChoiceChip, ChoiceChipGroup } from '@/ui/ChoiceChip';

type Props = {
  presets: string[];
  /** The selected preset; ignored while "Diğer" is selected. */
  selected?: string | null;
  otherSelected?: boolean;
  onPreset: (name: string) => void;
  onOther: () => void;
  disabled?: boolean;
};

/** Floor/group name presets as chips, plus "Diğer" for a free name. */
export function GroupChips({ presets, selected = null, otherSelected = false, onPreset, onOther, disabled = false }: Props) {
  const { t } = useTranslation();
  return (
    <ChoiceChipGroup>
      {presets.map((p) => (
        <ChoiceChip key={p} label={p} selected={!otherSelected && p === selected} disabled={disabled} onPress={() => onPreset(p)} />
      ))}
      <ChoiceChip key="other" label={t('setup.groupOther')} selected={otherSelected} disabled={disabled} onPress={onOther} />
    </ChoiceChipGroup>
  );
}
