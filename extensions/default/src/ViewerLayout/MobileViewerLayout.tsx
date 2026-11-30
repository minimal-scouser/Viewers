import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Icons, IconPresentationProvider, ToolButton } from '@ohif/ui-next';
import { HangingProtocolService } from '@ohif/core';
import { useAppConfig } from '@state';

import SidePanelWithServices from '../Components/SidePanelWithServices';
import { Toolbar } from '../Toolbar/Toolbar';
import usePatientInfo from '../hooks/usePatientInfo';
import { PatientInfoVisibility } from './HeaderPatientInfo/HeaderPatientInfo';
import useViewerHeaderActions from './useViewerHeaderActions';
import MobileInvestigationalUseBanner from './MobileInvestigationalUseBanner';

/** Primary-section buttons shown directly in the bottom bar; the rest go in "More". */
const BOTTOM_BAR_BUTTON_IDS = ['WindowLevel', 'Pan', 'Zoom', 'MeasurementTools', 'Layout'];
const isBottomBarButton = (id: string) => BOTTOM_BAR_BUTTON_IDS.includes(id);
const isMoreSheetButton = (id: string) => !BOTTOM_BAR_BUTTON_IDS.includes(id);

const TOP_BAR_HEIGHT = 48;
const FLOATING_BAR_HEIGHT = 52;
const FLOATING_BAR_GAP = 12;
const SAFE_BOTTOM = 'env(safe-area-inset-bottom, 0px)';
const SAFE_TOP = 'env(safe-area-inset-top, 0px)';

type DrawerSide = 'left' | 'right' | null;

const getDrawerWidth = () => Math.min(Math.round(window.innerWidth * 0.85), 360);

function IconButton({
  label,
  onClick,
  children,
  active = false,
  disabled = false,
  dataCy,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  dataCy?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      data-cy={dataCy}
      className={`text-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-md transition-colors disabled:opacity-40 ${
        active ? 'bg-primary/20' : 'hover:bg-muted active:bg-muted'
      }`}
    >
      {children}
    </button>
  );
}

function MobileViewerLayout({
  servicesManager,
  commandsManager,
  viewports,
  ViewportGridComp,
  extensionManager,
}: withAppTypes): React.ReactElement {
  const [appConfig] = useAppConfig();
  const { t } = useTranslation();
  const { panelService, hangingProtocolService, customizationService, viewportGridService } =
    servicesManager.services;

  const { menuOptions, onClickReturnButton } = useViewerHeaderActions(appConfig);
  const { patientInfo } = usePatientInfo();

  const [showLoadingIndicator, setShowLoadingIndicator] = useState(appConfig.showLoadingIndicator);
  const [hasLeftPanels, setHasLeftPanels] = useState(() => !!panelService.getPanels('left').length);
  const [hasRightPanels, setHasRightPanels] = useState(
    () => !!panelService.getPanels('right').length
  );
  // Panels start closed on phones so the image gets the whole screen.
  const [openDrawer, setOpenDrawer] = useState<DrawerSide>(null);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [drawerWidth, setDrawerWidth] = useState(getDrawerWidth);
  const hasForcedOneUp = useRef(false);

  const toggleDrawer = (side: Exclude<DrawerSide, null>) => {
    setIsMoreOpen(false);
    setOpenDrawer(current => (current === side ? null : side));
  };
  const closeDrawer = useCallback(() => setOpenDrawer(null), []);
  const closeMore = useCallback(() => setIsMoreOpen(false), []);

  // Same body setup as the desktop layout: no page scrolling.
  useEffect(() => {
    document.body.classList.add('bg-background', 'overflow-hidden');
    return () => document.body.classList.remove('bg-background', 'overflow-hidden');
  }, []);

  useEffect(() => {
    const onResize = () => setDrawerWidth(getDrawerWidth());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const { unsubscribe } = panelService.subscribe(panelService.EVENTS.PANELS_CHANGED, () => {
      setHasLeftPanels(!!panelService.getPanels('left').length);
      setHasRightPanels(!!panelService.getPanels('right').length);
    });
    return () => unsubscribe();
  }, [panelService]);

  // Hide the loading indicator once the hanging protocol is applied, and open
  // the study in a single viewport: a multi-viewport protocol (2x2, MPR...)
  // is reduced to its active viewport the first time. The Layout button can
  // still switch layouts afterwards.
  useEffect(() => {
    const { unsubscribe } = hangingProtocolService.subscribe(
      HangingProtocolService.EVENTS.PROTOCOL_CHANGED,
      () => {
        setShowLoadingIndicator(false);
        if (hasForcedOneUp.current) {
          return;
        }
        hasForcedOneUp.current = true;
        window.setTimeout(() => {
          const { layout } = viewportGridService.getState();
          if (layout && layout.numRows * layout.numCols > 1) {
            commandsManager.run('toggleOneUp');
          }
        }, 0);
      }
    );
    return () => unsubscribe();
  }, [hangingProtocolService, viewportGridService, commandsManager]);

  const LoadingIndicatorProgress = customizationService.getCustomization(
    'ui.loadingIndicatorProgress'
  );

  const viewportComponents = viewports.map(viewportComponent => {
    const entry = extensionManager.getModuleEntry(viewportComponent.namespace);
    if (!entry || !entry.component) {
      throw new Error(
        `${viewportComponent.namespace} is not valid for an extension module or no component found. Check that the extension is in the mode's extensionDependencies.`
      );
    }
    return {
      component: entry.component,
      isReferenceViewable: entry.isReferenceViewable,
      displaySetsToDisplay: viewportComponent.displaySetsToDisplay,
    };
  });

  const showPatientInfo = appConfig.showPatientInfo !== PatientInfoVisibility.DISABLED;
  const patientLabel = patientInfo.PatientName || patientInfo.PatientID || '';

  const runAndCloseMore = (fn: () => void) => () => {
    setIsMoreOpen(false);
    fn();
  };

  // The floating toolbar sits FLOATING_BAR_GAP above the bottom edge (plus the
  // home-indicator inset); the More sheet and banner stack just above it.
  const floatingBarBottom = `calc(${FLOATING_BAR_GAP}px + ${SAFE_BOTTOM})`;
  const aboveFloatingBar = `calc(${FLOATING_BAR_GAP + FLOATING_BAR_HEIGHT + 8}px + ${SAFE_BOTTOM})`;

  return (
    <div
      className="bg-background fixed inset-0 flex flex-col overflow-hidden"
      style={{ height: '100dvh' }}
      data-cy="mobile-viewer-layout"
    >
      {/* TOP BAR: left panel toggle, patient label, right panel toggle */}
      <div
        className="border-input bg-muted flex shrink-0 items-center gap-2 border-b px-1"
        style={{ height: `calc(${TOP_BAR_HEIGHT}px + ${SAFE_TOP})`, paddingTop: SAFE_TOP }}
      >
        <IconButton
          label={t('Common:Open left panel', 'Open left panel')}
          onClick={() => toggleDrawer('left')}
          active={openDrawer === 'left'}
          disabled={!hasLeftPanels}
          dataCy="mobile-left-panel-toggle"
        >
          <Icons.SidePanelCloseRight className="h-6 w-6" />
        </IconButton>
        <div className="min-w-0 flex-1 text-center">
          {showPatientInfo && patientLabel && (
            <div
              className="text-foreground truncate text-sm"
              data-cy="mobile-patient-label"
            >
              {patientLabel}
            </div>
          )}
        </div>
        <IconButton
          label={t('Common:Open right panel', 'Open right panel')}
          onClick={() => toggleDrawer('right')}
          active={openDrawer === 'right'}
          disabled={!hasRightPanels}
          dataCy="mobile-right-panel-toggle"
        >
          <Icons.SidePanelCloseLeft className="h-6 w-6" />
        </IconButton>
      </div>

      {/* The viewport runs under the floating toolbar, so lift the viewport's
          bottom text overlays and bottom action-corner buttons above it.
          Scoped to this layout; the desktop layout is untouched. */}
      <style>{`
        [data-cy="mobile-viewer-layout"] .bottom-\\[3px\\] {
          bottom: ${aboveFloatingBar} !important;
        }
        [data-cy="mobile-viewer-layout"] .viewport-overlay.overlay-bottom {
          bottom: calc(${aboveFloatingBar} + 30px) !important;
        }
      `}</style>

      {/* VIEWPORT GRID */}
      <div className="bg-background relative min-h-0 flex-1 overflow-hidden">
        {showLoadingIndicator && (
          <LoadingIndicatorProgress className="bg-background absolute inset-0 z-10 h-full w-full" />
        )}
        <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
          <ViewportGridComp
            servicesManager={servicesManager}
            viewportComponents={viewportComponents}
            commandsManager={commandsManager}
          />
        </div>
      </div>

      {/* FLOATING TOOLBAR: sized to its buttons, centered over the viewport.
          Hidden while a side drawer is open so it doesn't sit on top of it. */}
      <div
        className={`border-input bg-muted/90 fixed left-1/2 z-[35] flex -translate-x-1/2 items-center gap-1 rounded-full border px-2 shadow-lg backdrop-blur transition-opacity duration-200 ${
          openDrawer ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
        style={{ height: FLOATING_BAR_HEIGHT, bottom: floatingBarBottom }}
        data-cy="mobile-bottom-toolbar"
      >
        {/* Same icon presentation as the desktop header's toolbar */}
        <IconPresentationProvider
          size="large"
          IconContainer={ToolButton}
        >
          <div className="flex items-center gap-1">
            <Toolbar
              buttonSection="primary"
              include={isBottomBarButton}
            />
          </div>
        </IconPresentationProvider>
        <IconButton
          label={t('Common:More', 'More')}
          onClick={() => {
            setOpenDrawer(null);
            setIsMoreOpen(open => !open);
          }}
          active={isMoreOpen}
          dataCy="mobile-more-button"
        >
          <Icons.More className="h-6 w-6" />
        </IconButton>
      </div>

      {/* SIDE PANEL DRAWERS (overlay the image; one at a time) */}
      <div
        className={`fixed inset-0 z-30 bg-black/50 transition-opacity duration-200 ${
          openDrawer ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={closeDrawer}
        aria-hidden="true"
      />
      {hasLeftPanels && (
        <div
          className="bg-background fixed left-0 z-40 flex shadow-xl transition-transform duration-200"
          style={{
            top: SAFE_TOP,
            bottom: 0,
            width: drawerWidth,
            transform: openDrawer === 'left' ? 'translateX(0)' : 'translateX(-100%)',
          }}
          aria-hidden={openDrawer !== 'left'}
          data-cy="mobile-left-drawer"
        >
          <SidePanelWithServices
            side="left"
            servicesManager={servicesManager}
            isExpanded={openDrawer === 'left'}
            expandedWidth={drawerWidth}
            activeTabIndex={0}
            onOpen={() => setOpenDrawer('left')}
            onClose={closeDrawer}
          />
        </div>
      )}
      {hasRightPanels && (
        <div
          className="bg-background fixed right-0 z-40 flex justify-end shadow-xl transition-transform duration-200"
          style={{
            top: SAFE_TOP,
            bottom: 0,
            width: drawerWidth,
            transform: openDrawer === 'right' ? 'translateX(0)' : 'translateX(100%)',
          }}
          aria-hidden={openDrawer !== 'right'}
          data-cy="mobile-right-drawer"
        >
          <SidePanelWithServices
            side="right"
            servicesManager={servicesManager}
            isExpanded={openDrawer === 'right'}
            expandedWidth={drawerWidth}
            activeTabIndex={0}
            onOpen={() => setOpenDrawer('right')}
            onClose={closeDrawer}
          />
        </div>
      )}

      {/* MORE SHEET (floating card just above the floating toolbar) */}
      <div
        className={`fixed inset-0 z-30 bg-black/50 transition-opacity duration-200 ${
          isMoreOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={closeMore}
        aria-hidden="true"
      />
      <div
        className={`border-input bg-popover fixed left-2 right-2 z-40 max-h-[70dvh] overflow-y-auto rounded-xl border px-3 pb-3 pt-2 shadow-xl transition-all duration-200 ${
          isMoreOpen
            ? 'visible translate-y-0'
            : 'pointer-events-none invisible translate-y-4 opacity-0'
        }`}
        style={{ bottom: aboveFloatingBar }}
        aria-hidden={!isMoreOpen}
        data-cy="mobile-more-sheet"
      >
        <div className="bg-input mx-auto mb-2 h-1 w-10 rounded-full" />
        <div className="text-muted-foreground mb-1 px-1 text-xs uppercase tracking-wide">
          {t('Common:Tools', 'Tools')}
        </div>
        <IconPresentationProvider
          size="large"
          IconContainer={ToolButton}
        >
          <div className="flex flex-wrap items-center gap-1">
            <Toolbar
              buttonSection="primary"
              include={isMoreSheetButton}
              onAfterInteraction={closeMore}
            />
          </div>
        </IconPresentationProvider>

        <div className="bg-input my-2 h-px" />

        <div className="flex items-center gap-1">
          {appConfig.showStudyList && (
            <IconButton
              label={t('Header:Back to study list', 'Back to study list')}
              onClick={runAndCloseMore(onClickReturnButton)}
              dataCy="mobile-return-button"
            >
              <Icons.ArrowLeftBold className="h-5 w-5" />
            </IconButton>
          )}
          <IconButton
            label={t('Common:Undo', 'Undo')}
            onClick={() => commandsManager.run('undo')}
            dataCy="undo-btn"
          >
            <Icons.Undo />
          </IconButton>
          <IconButton
            label={t('Common:Redo', 'Redo')}
            onClick={() => commandsManager.run('redo')}
            dataCy="redo-btn"
          >
            <Icons.Redo />
          </IconButton>
        </div>

        <div className="bg-input my-2 h-px" />

        <div className="flex flex-col">
          {menuOptions.map(option => (
            <button
              key={option.title}
              type="button"
              onClick={runAndCloseMore(option.onClick)}
              className="text-foreground hover:bg-muted active:bg-muted flex items-center gap-3 rounded-md px-2 py-2.5 text-left text-sm"
            >
              <Icons.ByName
                name={option.icon}
                className="text-primary h-5 w-5"
              />
              {option.title}
            </button>
          ))}
        </div>
      </div>

      <MobileInvestigationalUseBanner
        dialogConfiguration={appConfig?.investigationalUseDialog}
        bottomOffset={aboveFloatingBar}
      />
    </div>
  );
}

export default MobileViewerLayout;
