import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@ohif/ui-next';

/**
 * Compact phone version of ui-next's InvestigationalUseDialog. It reads and
 * writes the same storage keys, so confirming it here also hides the desktop
 * dialog (and the other way round).
 */
const ShowDialogOption = {
  NeverShowDialog: 'never',
  AlwaysShowDialog: 'always',
  ShowOnceAndConfigure: 'configure',
};

const STORAGE_KEY = 'investigationalUseDialog';

function readStorage(storage: () => Storage) {
  try {
    return storage().getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStorage(storage: () => Storage, value: string) {
  try {
    storage().setItem(STORAGE_KEY, value);
  } catch {
    // Storage can be unavailable (private mode); hiding still works for this page.
  }
}

export default function MobileInvestigationalUseBanner({
  dialogConfiguration = { option: ShowDialogOption.AlwaysShowDialog },
  bottomOffset,
}: {
  dialogConfiguration?: { option: string; days?: number };
  bottomOffset: string;
}) {
  const { option, days } = dialogConfiguration;
  const [isHidden, setIsHidden] = useState(true);
  const { t } = useTranslation('InvestigationalUseDialog');

  useEffect(() => {
    switch (option) {
      case ShowDialogOption.AlwaysShowDialog:
        setIsHidden(!!readStorage(() => sessionStorage));
        break;
      case ShowDialogOption.ShowOnceAndConfigure: {
        const local = readStorage(() => localStorage);
        if (!local) {
          setIsHidden(false);
          break;
        }
        try {
          const { expiryDate } = JSON.parse(local);
          setIsHidden(!(new Date() > new Date(expiryDate)));
        } catch {
          setIsHidden(false);
        }
        break;
      }
      default:
        setIsHidden(true);
    }
  }, [option, days]);

  const confirmAndHide = () => {
    if (option === ShowDialogOption.ShowOnceAndConfigure) {
      const expiryDate = new Date();
      expiryDate.setDate(expiryDate.getDate() + (days ?? 0));
      writeStorage(() => localStorage, JSON.stringify({ expiryDate }));
    } else if (option === ShowDialogOption.AlwaysShowDialog) {
      writeStorage(() => sessionStorage, 'hidden');
    }
    setIsHidden(true);
  };

  if (isHidden) {
    return null;
  }

  return (
    <div
      className="border-input bg-popover fixed left-2 right-2 z-40 flex items-center gap-3 rounded-lg border px-3 py-2 shadow-lg"
      style={{ bottom: bottomOffset }}
      data-cy="mobile-investigational-use-banner"
    >
      <div className="text-foreground flex-1 text-[13px] leading-tight">
        OHIF Viewer is <span className="text-highlight">{t('for investigational use only')}</span>
      </div>
      <Button
        size="sm"
        onClick={confirmAndHide}
        dataCY="confirm-and-hide-button"
      >
        {t('Confirm and hide')}
      </Button>
    </div>
  );
}
