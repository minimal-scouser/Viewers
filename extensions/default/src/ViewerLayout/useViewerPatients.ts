import { useCallback, useEffect, useState } from 'react';
import { utils, useSystem } from '@ohif/core';

const { formatPN, formatDate } = utils;

export type ViewerStudy = {
  StudyInstanceUID: string;
  StudyDate: string;
  StudyDescription: string;
  modalities: string[];
  seriesCount: number;
};

export type ViewerPatient = {
  /** Grouping key: PatientID, else the name, else a placeholder. */
  key: string;
  PatientID: string;
  PatientName: string;
  PatientSex: string;
  PatientAge: string;
  PatientDOB: string;
  studies: ViewerStudy[];
};

const getInstance = displaySet => displaySet?.instances?.[0] || displaySet?.instance;

/** PatientID, else the formatted name; '' when the instance has neither. */
const getPatientKey = instance =>
  instance?.PatientID || (instance?.PatientName ? formatPN(instance.PatientName) : '') || '';

const toPatient = (key: string, instance): ViewerPatient => ({
  key,
  PatientID: instance.PatientID || '',
  PatientName: instance.PatientName ? formatPN(instance.PatientName) : '',
  PatientSex: instance.PatientSex || '',
  PatientAge: instance.PatientAge || '',
  PatientDOB: instance.PatientBirthDate ? formatDate(instance.PatientBirthDate) : '',
  studies: [],
});

const PATIENT_FIELDS = ['PatientID', 'PatientName', 'PatientSex', 'PatientAge', 'PatientDOB'];

/**
 * Every patient in the loaded display sets, each with its studies, plus the
 * patient shown in the active viewport. Unlike usePatientInfo, which only
 * reports whether patients are mixed, this keeps all of them so the mobile
 * layout can list them.
 */
function useViewerPatients() {
  const { servicesManager } = useSystem();
  const { displaySetService, viewportGridService } = servicesManager.services;

  const [patients, setPatients] = useState<ViewerPatient[]>([]);
  const [currentPatientKey, setCurrentPatientKey] = useState<string | null>(null);

  const updatePatients = useCallback(() => {
    const byKey = new Map<string, ViewerPatient>();
    const studiesByKey = new Map<string, Map<string, ViewerStudy>>();
    const displaySets = displaySetService
      .getActiveDisplaySets()
      .filter(displaySet => getInstance(displaySet));
    const getStudyUID = displaySet =>
      displaySet.StudyInstanceUID || getInstance(displaySet).StudyInstanceUID;

    // Some series (e.g. a derived SR) carry no patient identity at all. They
    // belong to their study's patient rather than to a patient of their own.
    const patientKeyByStudy = new Map<string, string>();
    displaySets.forEach(displaySet => {
      const key = getPatientKey(getInstance(displaySet));
      const studyUID = getStudyUID(displaySet);
      if (key && !patientKeyByStudy.has(studyUID)) {
        patientKeyByStudy.set(studyUID, key);
      }
    });

    displaySets.forEach(displaySet => {
      const instance = getInstance(displaySet);
      const studyUID = getStudyUID(displaySet);
      const key = getPatientKey(instance) || patientKeyByStudy.get(studyUID);
      if (!key) {
        return;
      }
      if (!byKey.has(key)) {
        byKey.set(key, toPatient(key, instance));
        studiesByKey.set(key, new Map());
      } else {
        // Fill in anything the first series of this patient was missing.
        const patient = byKey.get(key);
        const other = toPatient(key, instance);
        PATIENT_FIELDS.forEach(field => {
          if (!patient[field] && other[field]) {
            patient[field] = other[field];
          }
        });
      }

      const studies = studiesByKey.get(key);
      if (!studies.has(studyUID)) {
        studies.set(studyUID, {
          StudyInstanceUID: studyUID,
          StudyDate: instance.StudyDate ? formatDate(instance.StudyDate) : '',
          StudyDescription: instance.StudyDescription || '',
          modalities: [],
          seriesCount: 0,
        });
      }
      const study = studies.get(studyUID);
      if (!study.StudyDate && instance.StudyDate) {
        study.StudyDate = formatDate(instance.StudyDate);
      }
      if (!study.StudyDescription && instance.StudyDescription) {
        study.StudyDescription = instance.StudyDescription;
      }
      study.seriesCount += 1;
      const modality = displaySet.Modality || instance.Modality;
      if (modality && !study.modalities.includes(modality)) {
        study.modalities.push(modality);
      }
    });

    byKey.forEach((patient, key) => {
      patient.studies = Array.from(studiesByKey.get(key).values());
    });
    setPatients(Array.from(byKey.values()));
  }, [displaySetService]);

  const updateCurrentPatient = useCallback(() => {
    const { activeViewportId, viewports } = viewportGridService.getState();
    const viewport = viewports.get(activeViewportId);
    const displaySetInstanceUID = viewport?.displaySetInstanceUIDs?.[0];
    if (!displaySetInstanceUID) {
      return;
    }
    const instance = getInstance(displaySetService.getDisplaySetByUID(displaySetInstanceUID));
    const key = getPatientKey(instance);
    if (key) {
      setCurrentPatientKey(key);
    }
  }, [displaySetService, viewportGridService]);

  useEffect(() => {
    updatePatients();
    updateCurrentPatient();

    const subscriptions = [
      displaySetService.subscribe(displaySetService.EVENTS.DISPLAY_SETS_ADDED, updatePatients),
      displaySetService.subscribe(displaySetService.EVENTS.DISPLAY_SETS_CHANGED, updatePatients),
      displaySetService.subscribe(displaySetService.EVENTS.DISPLAY_SETS_REMOVED, updatePatients),
      viewportGridService.subscribe(
        viewportGridService.EVENTS.ACTIVE_VIEWPORT_ID_CHANGED,
        updateCurrentPatient
      ),
      viewportGridService.subscribe(
        viewportGridService.EVENTS.GRID_STATE_CHANGED,
        updateCurrentPatient
      ),
      viewportGridService.subscribe(
        viewportGridService.EVENTS.VIEWPORTS_READY,
        updateCurrentPatient
      ),
    ];
    return () => subscriptions.forEach(({ unsubscribe }) => unsubscribe());
  }, [displaySetService, viewportGridService, updatePatients, updateCurrentPatient]);

  // Until a viewport shows something, treat the first patient as current.
  const currentPatient =
    patients.find(patient => patient.key === currentPatientKey) || patients[0] || null;

  return { patients, currentPatient, isMixedPatients: patients.length > 1 };
}

export default useViewerPatients;
