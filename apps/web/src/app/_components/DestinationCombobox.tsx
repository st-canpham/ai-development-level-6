'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { PLACE_QUERY_MAX_LENGTH, type PlaceSuggestion } from '@travel/shared';
import { PlaceSuggestionOptions } from '@shared/components/places';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandList,
} from '@shared/components/ui/command';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from '@shared/components/ui/popover';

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
 * The destination box of the create form (REQ-46-10): a combobox named "Bạn
 * muốn đi đâu?" with the city suggestions of the search as options (name and
 * address). The list is a popover laid over the page under the box, as wide
 * as the box, so the form does not move; focus stays in the box while it is
 * open. It closes on a pick, on Escape and on a press or focus elsewhere.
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
  const boxRef = useRef<HTMLDivElement>(null);
  // Whether the person wants the list: typing or coming back to the box asks
  // for it, a pick or a press elsewhere dismisses it.
  const [isListWanted, setIsListWanted] = useState(false);
  const hasList = suggestions.length > 0 || hasNoResults;

  const handleTextChange = (value: string) => {
    setIsListWanted(true);
    onTextChange(value);
  };

  const handleSelect = (suggestion: PlaceSuggestion) => {
    setIsListWanted(false);
    onSelect(suggestion);
  };

  return (
    <Command
      label={t('destinationLabel')}
      shouldFilter={false}
      className="h-auto overflow-visible bg-transparent"
    >
      <Popover open={isListWanted && hasList} onOpenChange={setIsListWanted}>
        <PopoverAnchor asChild>
          <div
            ref={boxRef}
            className="h-9 rounded-md border border-input shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 has-[[aria-invalid=true]]:border-destructive has-[[aria-invalid=true]]:ring-destructive/20 *:data-[slot=command-input-wrapper]:h-full *:data-[slot=command-input-wrapper]:border-b-0 dark:bg-input/30 dark:has-[[aria-invalid=true]]:ring-destructive/40"
          >
            <CommandInput
              className="h-full py-0"
              aria-label={t('destinationLabel')}
              aria-invalid={isInvalid}
              aria-describedby={errorId}
              placeholder={t('destinationLabel')}
              maxLength={PLACE_QUERY_MAX_LENGTH}
              value={text}
              onValueChange={handleTextChange}
              onFocus={() => {
                setIsListWanted(true);
              }}
            />
          </div>
        </PopoverAnchor>
        <PopoverContent
          // The listbox inside names itself; the popover is only its frame.
          role="presentation"
          align="start"
          className="w-(--radix-popover-trigger-width) p-0 data-[state=closed]:animate-none"
          // Focus stays in the box, so typing goes on while the list shows.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
          }}
          onMouseDown={(event) => {
            event.preventDefault();
          }}
          // A press in the box itself is not a press elsewhere.
          onInteractOutside={(event) => {
            if (
              event.target instanceof Node &&
              boxRef.current?.contains(event.target)
            ) {
              event.preventDefault();
            }
          }}
        >
          <CommandList label={t('destinationLabel')}>
            {hasNoResults && (
              <CommandEmpty>{tPlaces('noResults')}</CommandEmpty>
            )}
            <PlaceSuggestionOptions
              suggestions={suggestions}
              onSelect={handleSelect}
            />
          </CommandList>
          {suggestions.length > 0 && (
            <p className="border-t px-3 py-2 text-xs text-muted-foreground">
              {tPlaces('attribution')}
            </p>
          )}
        </PopoverContent>
      </Popover>
    </Command>
  );
};
