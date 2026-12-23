'use client';

import {
  CreateTripFormView,
  type CreateTripFormErrors,
  type CreateTripFormValues,
} from './CreateTripFormView';

const EMPTY_VALUES: CreateTripFormValues = {
  destinationText: '',
  startDate: '',
  endDate: '',
  dayCount: '',
};
const NO_ERRORS: CreateTripFormErrors = {};

const handleNothing = () => undefined;

/**
 * The create form of the home page. It will hold the typed values, search
 * destinations as place search does (guest session first), check the dates
 * with `toTripDates`, create the trip with TripService and go to
 * `/trips/<id>`.
 */
export const CreateTripForm = () => (
  <CreateTripFormView
    values={EMPTY_VALUES}
    suggestions={[]}
    hasNoResults={false}
    hasSuggestionsError={false}
    rangeDayCount={null}
    errors={NO_ERRORS}
    hasSaveError={false}
    isSaving={false}
    onDestinationTextChange={handleNothing}
    onDestinationSelect={handleNothing}
    onStartDateChange={handleNothing}
    onEndDateChange={handleNothing}
    onDayCountChange={handleNothing}
    onRetrySuggestions={handleNothing}
    onSubmit={handleNothing}
  />
);
