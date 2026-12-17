import { useTranslations } from 'next-intl';
import { X, type LucideIcon } from 'lucide-react';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@shared/components/ui/alert';
import { Button } from '@shared/components/ui/button';

interface AuthNoticeProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  isError?: boolean;
  onDismiss: () => void;
}

/** A dismissible, non-blocking notice shown under the header. */
export const AuthNotice = ({
  icon: Icon,
  title,
  description,
  isError = false,
  onDismiss,
}: AuthNoticeProps) => {
  const t = useTranslations('auth');

  return (
    <div className="container mx-auto px-4 pt-4">
      <Alert variant={isError ? 'destructive' : 'default'} className="pr-12">
        <Icon aria-hidden />
        <AlertTitle>{title}</AlertTitle>
        {description && <AlertDescription>{description}</AlertDescription>}
        <Button
          variant="ghost"
          size="icon-sm"
          className="absolute top-2 right-2"
          aria-label={t('dismiss')}
          onClick={onDismiss}
        >
          <X aria-hidden />
        </Button>
      </Alert>
    </div>
  );
};
