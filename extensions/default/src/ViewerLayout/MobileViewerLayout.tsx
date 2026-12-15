import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Icons, IconPresentationProvider, ToolButton } from '@ohif/ui-next';
import { HangingProtocolService } from '@ohif/core';
import { useAppConfig } from '@state';

import SidePanelWithServices from '../Components/SidePanelWithServices';
import { Toolbar } from '../Toolbar/Toolbar';
import useViewerPatients from './useViewerPatients';
import MobilePatientSheet from './MobilePatientSheet';
import useLongPressTooltip from './useLongPressTooltip';
import type { LongPressTooltip } from './useLongPressTooltip';
import { PatientInfoVisibility } from './HeaderPatientInfo/HeaderPatientInfo';
import useViewerHeaderActions from './useViewerHeaderActions';
import MobileInvestigationalUseBanner from './MobileInvestigationalUseBanner';

/**
 * Buttons shown directly in the floating bar, in order; the rest of the
 * primary section goes in "More". StackScroll is not in the desktop primary
 * section (it sits in the More Tools list), but on a phone a one-finger drag
 * through the slices is the main gesture, so it gets its own button here.
 */
const BOTTOM_BAR_BUTTON_IDS = [
  'StackScroll',
  'WindowLevel',
  'Pan',
  'Zoom',
  'MeasurementTools',
  'Layout',
];
const BOTTOM_BAR_SECTION = 'mobileBottomBar';
/** The tool a one-finger drag starts with on a phone. */
const DEFAULT_MOBILE_TOOL = 'StackScroll';
/**
 * The desktop "More Tools" split button. In the More sheet its tools are
 * listed inline under an expand toggle instead of in a dropdown.
 */
const MORE_TOOLS_ID = 'MoreTools';
const isMoreSheetButton = (id: string) =>
  !BOTTOM_BAR_BUTTON_IDS.includes(id) && id !== MORE_TOOLS_ID;

const TOP_BAR_HEIGHT = 48;
const FLOATING_BAR_HEIGHT = 52;
/** Tool buttons are 40px squares with an 8px radius (ToolButton's rounded-lg). */
const TOOL_BUTTON_SIZE = 40;
const TOOL_BUTTON_RADIUS = 8;
/**
 * Gap between the bar's edge and its buttons, the same on all sides. The bar's
 * corner radius is the button radius plus this gap, so the bar's rounded ends
 * run parallel to an active button's outline.
 */
const FLOATING_BAR_INSET = (FLOATING_BAR_HEIGHT - TOOL_BUTTON_SIZE) / 2;
const FLOATING_BAR_RADIUS = TOOL_BUTTON_RADIUS + FLOATING_BAR_INSET;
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
      className={`text-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors disabled:opacity-40 ${
        active ? 'bg-primary/20' : 'hover:bg-muted active:bg-muted'
      }`}
    >
      {children}
    </button>
  );
}

/**
 * Where to put a long-press label: above buttons in the lower half of the
 * screen and below the rest; centred on the button, except near the screen
 * edges, where it is anchored to that side so it isn't cut off.
 */
function getTooltipPosition({ x, top, bottom }: LongPressTooltip): React.CSSProperties {
  const EDGE = 8;
  const width = window.innerWidth;
  const above = top > window.innerHeight / 2;
  const style: React.CSSProperties = above ? { top: top - EDGE } : { top: bottom + EDGE };
  const translateY = above ? '-100%' : '0';
  if (x < width * 0.25) {
    return { ...style, left: Math.max(EDGE, x - 20), transform: `translateY(${translateY})` };
  }
  if (x > width * 0.75) {
    return {
      ...style,
      right: Math.max(EDGE, width - x - 20),
      transform: `translateY(${translateY})`,
    };
  }
  return { ...style, left: x, transform: `translate(-50%, ${translateY})` };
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
  const {
    panelService,
    hangingProtocolService,
    customizationService,
    viewportGridService,
    toolbarService,
  } = servicesManager.services;

  const { menuOptions } = useViewerHeaderActions(appConfig);
  const { patients, currentPatient, isMixedPatients } = useViewerPatients();
  const longPressTooltip = useLongPressTooltip();

  const [showLoadingIndicator, setShowLoadingIndicator] = useState(appConfig.showLoadingIndicator);
  const [hasLeftPanels, setHasLeftPanels] = useState(() => !!panelService.getPanels('left').length);
  const [hasRightPanels, setHasRightPanels] = useState(
    () => !!panelService.getPanels('right').length
  );
  // Panels start closed on phones so the image gets the whole screen.
  const [openDrawer, setOpenDrawer] = useState<DrawerSide>(null);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isPatientSheetOpen, setIsPatientSheetOpen] = useState(false);
  const [drawerWidth, setDrawerWidth] = useState(getDrawerWidth);
  const hasForcedOneUp = useRef(false);

  const toggleDrawer = (side: Exclude<DrawerSide, null>) => {
    setIsMoreOpen(false);
    setIsPatientSheetOpen(false);
    setOpenDrawer(current => (current === side ? null : side));
  };
  const closeDrawer = useCallback(() => setOpenDrawer(null), []);
  const [isMoreToolsExpanded, setIsMoreToolsExpanded] = useState(false);
  const closeMore = useCallback(() => {
    setIsMoreOpen(false);
    setIsMoreToolsExpanded(false);
  }, []);
  const closePatientSheet = useCallback(() => setIsPatientSheetOpen(false), []);
  const togglePatientSheet = () => {
    setOpenDrawer(null);
    setIsMoreOpen(false);
    setIsPatientSheetOpen(open => !open);
  };

  // Same body setup as the desktop layout: no page scrolling. The extra class
  // scopes the phone-only CSS below to things rendered outside this layout's
  // DOM (dropdown menus and modals live in portals under <body>).
  useEffect(() => {
    document.body.classList.add('bg-background', 'overflow-hidden', 'ohif-mobile-viewer');
    return () =>
      document.body.classList.remove('bg-background', 'overflow-hidden', 'ohif-mobile-viewer');
  }, []);

  // The floating bar renders its own toolbar section. Only buttons the mode
  // registered are added, so a mode without one of them just shows fewer.
  // The mode registers its buttons and sections after this layout mounts (and
  // that replaces all sections), so keep the section in sync on every toolbar
  // change. It only writes when the section is missing or out of date, so its
  // own TOOL_BAR_MODIFIED event doesn't loop.
  useEffect(() => {
    const syncSection = () => {
      const ids = BOTTOM_BAR_BUTTON_IDS.filter(id => toolbarService.getButton(id));
      const current = toolbarService.state.buttonSections[BOTTOM_BAR_SECTION] || [];
      if (current.length === ids.length && current.every((id, i) => id === ids[i])) {
        return;
      }
      if (current.length) {
        toolbarService.clearButtonSection(BOTTOM_BAR_SECTION);
      }
      toolbarService.updateSection(BOTTOM_BAR_SECTION, ids);
    };
    syncSection();
    const { unsubscribe } = toolbarService.subscribe(
      toolbarService.EVENTS.TOOL_BAR_MODIFIED,
      syncSection
    );
    return () => unsubscribe();
  }, [toolbarService]);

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
          // Stack scroll is otherwise only on a three-finger drag (and the
          // mouse wheel); make it the one-finger tool on phones.
          // (Button props carry no id, so pass itemId the way a click does.)
          if (toolbarService.getButton(DEFAULT_MOBILE_TOOL)) {
            toolbarService.recordInteraction({
              ...toolbarService.getButtonProps(DEFAULT_MOBILE_TOOL),
              itemId: DEFAULT_MOBILE_TOOL,
            });
          }
        }, 0);
      }
    );
    return () => unsubscribe();
  }, [hangingProtocolService, viewportGridService, commandsManager, toolbarService]);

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
  const patientLabel = currentPatient?.PatientName || currentPatient?.PatientID || '';
  const patientDetails = currentPatient
    ? [
        currentPatient.PatientID,
        currentPatient.PatientSex,
        currentPatient.PatientAge || currentPatient.PatientDOB,
      ].filter(Boolean)
    : [];

  const runAndCloseMore = (fn: () => void) => () => {
    closeMore();
    fn();
  };
  const hasMoreTools =
    !!toolbarService.getButton(MORE_TOOLS_ID) &&
    toolbarService.getButtonSection(MORE_TOOLS_ID).length > 0;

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
        data-long-press-tooltips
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
        <div className="flex min-w-0 flex-1 justify-center">
          {showPatientInfo && patientLabel && (
            <button
              type="button"
              onClick={togglePatientSheet}
              aria-expanded={isPatientSheetOpen}
              aria-label={t('PatientInfo:Show patient details', 'Show patient details')}
              className={`flex min-w-0 max-w-full items-center gap-1 rounded-md px-2 py-0.5 ${
                isPatientSheetOpen ? 'bg-primary/20' : 'hover:bg-background active:bg-background'
              }`}
              data-cy="mobile-patient-label"
            >
              <span className="min-w-0 text-center">
                <span className="text-foreground block truncate text-sm leading-tight">
                  {patientLabel}
                </span>
                {patientDetails.length > 0 && (
                  <span className="text-muted-foreground block truncate text-xs leading-tight">
                    {patientDetails.join(' · ')}
                  </span>
                )}
              </span>
              <Icons.ChevronOpen
                className={`text-primary h-4 w-4 shrink-0 transition-transform ${
                  isPatientSheetOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          )}
        </div>
        {showPatientInfo && isMixedPatients && (
          <button
            type="button"
            onClick={togglePatientSheet}
            aria-label={t('PatientInfo:{{count}} patients loaded', {
              count: patients.length,
              defaultValue: '{{count}} patients loaded',
            })}
            title={t('PatientInfo:Multiple patients', 'Multiple patients')}
            className={`text-primary relative flex h-10 w-10 shrink-0 items-center justify-center rounded-md ${
              isPatientSheetOpen ? 'bg-primary/20' : 'hover:bg-background active:bg-background'
            }`}
            data-cy="mobile-multiple-patients-button"
          >
            <Icons.MultiplePatients className="h-6 w-6" />
            <span className="bg-primary text-primary-foreground absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none">
              {patients.length}
            </span>
          </button>
        )}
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
        /* Dropdown menus (e.g. the More Tools list) can be taller than the
           space above or below their button: cap them to the room Radix
           measured and let them scroll instead of running off screen. */
        body.ohif-mobile-viewer [data-radix-menu-content] {
          max-height: var(--radix-dropdown-menu-content-available-height, 70dvh);
          overflow-y: auto;
        }
        /* Modals: never wider or taller than the screen; scroll inside. */
        body.ohif-mobile-viewer [role="dialog"][data-state] {
          max-width: calc(100vw - 16px);
          max-height: calc(100dvh - 16px);
          overflow-y: auto;
        }
        /* The dialog is a CSS grid; without this its children keep the width
           of their widest content (e.g. the Capture preview) and overflow. */
        /* Holding a button shows its name (useLongPressTooltip); keep the
           browser's own long-press callout and text selection out of it. */
        [data-long-press-tooltips] button {
          -webkit-touch-callout: none;
          -webkit-user-select: none;
          user-select: none;
        }
        body.ohif-mobile-viewer [role="dialog"][data-state] > * {
          min-width: 0;
        }
        /* Image modals (Capture) take the whole screen. The image modal lays
           itself out as a column that fills this height, so the preview
           shrinks to leave room for the options and buttons: no scrolling. */
        body.ohif-mobile-viewer [role="dialog"][data-state]:has([data-image-modal]) {
          top: 0 !important;
          left: 0 !important;
          transform: none !important;
          width: 100vw !important;
          max-width: 100vw !important;
          height: 100dvh !important;
          max-height: 100dvh !important;
          border-radius: 0 !important;
          display: flex !important;
          flex-direction: column;
          gap: 0;
          overflow: hidden !important;
          padding: calc(12px + ${SAFE_TOP}) 12px calc(12px + ${SAFE_BOTTOM}) !important;
        }
        body.ohif-mobile-viewer [role="dialog"][data-state] > :has(> [data-image-modal]) {
          flex: 1 1 auto;
          min-height: 0;
          display: flex;
          flex-direction: column;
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
        className={`border-input bg-muted/90 fixed left-1/2 z-[35] flex -translate-x-1/2 items-center gap-1 border shadow-lg backdrop-blur transition-opacity duration-200 ${
          openDrawer ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
        style={{
          height: FLOATING_BAR_HEIGHT,
          bottom: floatingBarBottom,
          borderRadius: FLOATING_BAR_RADIUS,
          // The border sits inside the height, so take it off the side inset.
          paddingLeft: FLOATING_BAR_INSET - 1,
          paddingRight: FLOATING_BAR_INSET - 1,
        }}
        data-cy="mobile-bottom-toolbar"
        data-long-press-tooltips
      >
        {/* Same icon presentation as the desktop header's toolbar */}
        <IconPresentationProvider
          size="large"
          IconContainer={ToolButton}
        >
          <div className="flex items-center gap-1">
            <Toolbar buttonSection={BOTTOM_BAR_SECTION} />
          </div>
        </IconPresentationProvider>
        <IconButton
          label={t('Common:More', 'More')}
          onClick={() => {
            setOpenDrawer(null);
            setIsPatientSheetOpen(false);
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
        data-long-press-tooltips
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
            {hasMoreTools && (
              <IconButton
                label={
                  isMoreToolsExpanded
                    ? t('Common:Show fewer tools', 'Show fewer tools')
                    : t('Common:Show more tools', 'Show more tools')
                }
                onClick={() => setIsMoreToolsExpanded(expanded => !expanded)}
                active={isMoreToolsExpanded}
                dataCy="mobile-more-tools-toggle"
              >
                <Icons.ChevronOpen
                  className={`h-5 w-5 transition-transform ${
                    isMoreToolsExpanded ? 'rotate-180' : ''
                  }`}
                />
              </IconButton>
            )}
          </div>
          {/* The More Tools list, inline instead of in a dropdown */}
          {hasMoreTools && isMoreToolsExpanded && (
            <div
              className="border-input mt-1 flex flex-wrap items-center gap-1 border-t pt-2"
              data-cy="mobile-more-tools"
            >
              <Toolbar
                buttonSection={MORE_TOOLS_ID}
                onAfterInteraction={closeMore}
              />
            </div>
          )}
        </IconPresentationProvider>

        <div className="bg-input my-2 h-px" />

        {/* Undo/redo and the header menu (About, Appearance, ...) as icons */}
        <div className="flex flex-wrap items-center gap-1">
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
          {menuOptions.length > 0 && <div className="bg-input mx-1 h-6 w-px" />}
          {menuOptions.map(option => (
            <IconButton
              key={option.title}
              label={option.title}
              onClick={runAndCloseMore(option.onClick)}
            >
              <Icons.ByName
                name={option.icon}
                className="h-5 w-5"
              />
            </IconButton>
          ))}
        </div>
      </div>

      {showPatientInfo && (
        <MobilePatientSheet
          isOpen={isPatientSheetOpen}
          onClose={closePatientSheet}
          patients={patients}
          currentPatient={currentPatient}
          top={`calc(${TOP_BAR_HEIGHT + 4}px + ${SAFE_TOP})`}
        />
      )}

      {longPressTooltip && (
        <div
          role="tooltip"
          className="bg-popover text-foreground border-input pointer-events-none fixed z-[60] whitespace-nowrap rounded-md border px-2 py-1 text-sm shadow-lg"
          style={getTooltipPosition(longPressTooltip)}
          data-cy="mobile-long-press-tooltip"
        >
          {longPressTooltip.label}
        </div>
      )}

      <MobileInvestigationalUseBanner
        dialogConfiguration={appConfig?.investigationalUseDialog}
        bottomOffset={aboveFloatingBar}
      />
    </div>
  );
}

export default MobileViewerLayout;
