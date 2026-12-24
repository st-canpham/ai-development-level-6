'use client';

import { useId } from 'react';
import type { PlaceSuggestion } from '@travel/shared';
import { CommandItem } from '@shared/components/ui/command';

interface PlaceSuggestionOptionsProps {
  suggestions: PlaceSuggestion[];
  onSelect: (suggestion: PlaceSuggestion) => void;
}

/**
 * The options of a place combobox, inside a `CommandList`: one option per
 * suggestion, named after the place and described by its address.
 */
export const PlaceSuggestionOptions = ({
  suggestions,
  onSelect,
}: PlaceSuggestionOptionsProps) => {
  const optionId = useId();

  return (
    <>
      {suggestions.map((suggestion, index) => (
        <CommandItem
          key={suggestion.placeId}
          value={suggestion.placeId}
          aria-labelledby={`${optionId}-${index}-name`}
          aria-describedby={`${optionId}-${index}-address`}
          className="flex-col items-start gap-0"
          onSelect={() => {
            onSelect(suggestion);
          }}
        >
          <span id={`${optionId}-${index}-name`} className="font-medium">
            {suggestion.name}
          </span>
          <span
            id={`${optionId}-${index}-address`}
            className="text-xs text-muted-foreground"
          >
            {suggestion.address}
          </span>
        </CommandItem>
      ))}
    </>
  );
};
