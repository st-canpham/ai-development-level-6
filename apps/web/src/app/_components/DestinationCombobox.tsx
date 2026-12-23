'use client';

import { useTranslations } from 'next-intl';
import { PLACE_QUERY_MAX_LENGTH, type PlaceSuggestion } from '@travel/shared';
import { PlaceSuggestionOptions } from '@shared/components/places';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandList,
} from '@shared/components/ui/command';

interface DestinationComboboxProps {
  /** The text in the box: what the person typed, or the picked place's name. */
  text: string;
  suggestions: PlaceSuggestion[];
  /** A search answered with no suggestion. */
  hasNoResults: boolean;
  isInvalid: boolean;
  /** Id of the element that holds the field error, when there is one. */
  errorId?: string;
  onTextChange: (text: string) => void;
  onSelect: (suggestion: PlaceSuggestion) => void;
}

/**
 * The destination box of the create form: a combobox named "Bạn muốn đi đâu?"
 * with the place suggestions of the search as options (name and address).
 */
export const DestinationCombobox = ({
  text,
  suggestions,
  hasNoResults,
  isInvalid,
  errorId,
  onTextChange,
  onSelect,
}: DestinationComboboxProps) => {
  const t = useTranslations('trips.create');
  const tPlaces = useTranslations('places');

  return (
    <Command
      label={t('destinationLabel')}
      shouldFilter={false}
      className="h-auto rounded-lg border"
    >
      <CommandInput
        aria-label={t('destinationLabel')}
        aria-invalid={isInvalid}
        aria-describedby={errorId}
        placeholder={t('destinationLabel')}
        maxLength={PLACE_QUERY_MAX_LENGTH}
        value={text}
        onValueChange={onTextChange}
      />
      <CommandList label={t('destinationLabel')}>
        {hasNoResults && <CommandEmpty>{tPlaces('noResults')}</CommandEmpty>}
        <PlaceSuggestionOptions suggestions={suggestions} onSelect={onSelect} />
      </CommandList>
      {suggestions.length > 0 && (
        <p className="border-t px-3 py-2 text-xs text-muted-foreground">
          {tPlaces('attribution')}
        </p>
      )}
    </Command>
  );
};
