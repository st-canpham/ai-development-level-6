import { CircleAlert } from 'lucide-react';
import { Alert, AlertDescription } from '@shared/components/ui/alert';
import { Button } from '@shared/components/ui/button';

interface RetryAlertProps {
  message: string;
  retryLabel: string;
  onRetry: () => void;
}

/** An error alert with one button that runs the failed action again. */
export const RetryAlert = ({
  message,
  retryLabel,
  onRetry,
}: RetryAlertProps) => (
  <Alert variant="destructive">
    <CircleAlert aria-hidden />
    <AlertDescription>{message}</AlertDescription>
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="col-start-2 mt-2 w-fit"
      onClick={onRetry}
    >
      {retryLabel}
    </Button>
  </Alert>
);
