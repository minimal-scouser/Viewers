import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Icons } from '@ohif/ui-next';

import type { ViewerPatient } from './useViewerPatients';

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-muted-foreground text-xs">{label}</div>
      <div className="text-foreground truncate text-sm">{value || '—'}</div>
    </div>
  );
}

function PatientCard({
  patient,
  isCurrent,
  showBadge,
}: {
  patient: ViewerPatient;
  isCurrent: boolean;
  showBadge: boolean;
}) {
  const { t } = useTranslation('PatientInfo');

  return (
    <div
      className={`rounded-lg border p-3 ${
        isCurrent ? 'border-primary bg-primary/10' : 'border-input bg-muted/40'
      }`}
      aria-current={isCurrent ? 'true' : undefined}
      data-cy={isCurrent ? 'mobile-patient-card-current' : 'mobile-patient-card'}
    >
      <div className="flex items-center gap-2">
        <Icons.Patient
          className={`h-5 w-5 shrink-0 ${isCurrent ? 'text-primary' : 'text-muted-foreground'}`}
        />
        <div className="text-foreground min-w-0 flex-1 truncate text-base font-medium">
          {patient.PatientName || t('Unknown patient', 'Unknown patient')}
        </div>
        {isCurrent && showBadge && (
          <span className="bg-primary text-primary-foreground shrink-0 rounded-full px-2 py-0.5 text-xs font-medium">
            {t('Viewing', 'Viewing')}
          </span>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
        <Field
          label={t('Patient ID', 'Patient ID')}
          value={patient.PatientID}
        />
        <Field
          label={t('Sex', 'Sex')}
          value={patient.PatientSex}
        />
        <Field
          label={t('Date of birth', 'Date of birth')}
          value={patient.PatientDOB}
        />
        <Field
          label={t('Age', 'Age')}
          value={patient.PatientAge}
        />
      </div>

      {patient.studies.length > 0 && (
        <div className="border-input mt-3 border-t pt-2">
          <div className="text-muted-foreground mb-1 text-xs">
            {t('Studies', 'Studies')} ({patient.studies.length})
          </div>
          <ul className="space-y-1">
            {patient.studies.map(study => (
              <li
                key={study.StudyInstanceUID}
                className="text-foreground flex items-baseline gap-2 text-sm"
              >
                <span className="text-muted-foreground shrink-0 text-xs">
                  {study.StudyDate || '—'}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {study.StudyDescription || t('No description', 'No description')}
                </span>
                <span className="text-muted-foreground shrink-0 text-xs">
                  {study.modalities.join('/')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * Patient details for the mobile viewer, opened from the top bar. With more
 * than one patient loaded it lists all of them, the one in the active
 * viewport first and marked "Viewing".
 */
function MobilePatientSheet({
  isOpen,
  onClose,
  patients,
  currentPatient,
  top,
}: {
  isOpen: boolean;
  onClose: () => void;
  patients: ViewerPatient[];
  currentPatient: ViewerPatient | null;
  /** Distance from the top of the screen; the sheet hangs below the top bar. */
  top: string;
}) {
  const { t } = useTranslation('PatientInfo');
  const isMixed = patients.length > 1;
  const ordered = currentPatient
    ? [currentPatient, ...patients.filter(patient => patient.key !== currentPatient.key)]
    : patients;

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  return (
    <>
      <div
        className={`fixed inset-0 z-30 bg-black/50 transition-opacity duration-200 ${
          isOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isMixed ? t('Patients', 'Patients') : t('Patient', 'Patient')}
        aria-hidden={!isOpen}
        className={`border-input bg-popover fixed left-2 right-2 z-40 flex max-h-[70dvh] flex-col rounded-xl border shadow-xl transition-all duration-200 ${
          isOpen ? 'visible translate-y-0' : 'pointer-events-none invisible -translate-y-4 opacity-0'
        }`}
        style={{ top }}
        data-cy="mobile-patient-sheet"
      >
        <div className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-3">
          {isMixed ? (
            <Icons.MultiplePatients className="text-primary h-5 w-5" />
          ) : (
            <Icons.Patient className="text-primary h-5 w-5" />
          )}
          <div className="text-foreground flex-1 text-base font-medium">
            {isMixed
              ? t('{{count}} patients loaded', {
                  count: patients.length,
                  defaultValue: '{{count}} patients loaded',
                })
              : t('Patient', 'Patient')}
          </div>
          <button
            type="button"
            aria-label={t('Common:Close', 'Close')}
            onClick={onClose}
            className="text-primary hover:bg-muted active:bg-muted flex h-8 w-8 items-center justify-center rounded-md"
          >
            <Icons.Close className="h-4 w-4" />
          </button>
        </div>
        {isMixed && (
          <div className="text-muted-foreground shrink-0 px-3 pb-2 text-xs">
            {t(
              'The highlighted patient is shown in the active viewport.',
              'The highlighted patient is shown in the active viewport.'
            )}
          </div>
        )}
        <div className="min-h-0 space-y-2 overflow-y-auto px-3 pb-3">
          {ordered.map(patient => (
            <PatientCard
              key={patient.key}
              patient={patient}
              isCurrent={patient.key === currentPatient?.key}
              showBadge={isMixed}
            />
          ))}
        </div>
      </div>
    </>
  );
}

export default MobilePatientSheet;
