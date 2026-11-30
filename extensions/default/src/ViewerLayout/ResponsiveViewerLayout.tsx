import React, { useState } from 'react';

import ViewerLayout from './index';
import MobileViewerLayout from './MobileViewerLayout';
import { isMobileWidth } from '../utils/isMobileWidth';

/**
 * Picks the viewer layout by screen width when the viewer opens: the mobile
 * layout (top bar with panel toggles, bottom toolbar, overlay drawers) below
 * 768px, the standard desktop ViewerLayout otherwise.
 *
 * The choice is kept for the life of the viewer. Switching layouts live would
 * remount the viewport grid and side panels and lose their state, and phones
 * in landscape are wider than 768px, so rotating a phone keeps the mobile
 * layout instead.
 */
function ResponsiveViewerLayout(props: withAppTypes) {
  const [isMobile] = useState(isMobileWidth);

  return isMobile ? <MobileViewerLayout {...props} /> : <ViewerLayout {...props} />;
}

export default ResponsiveViewerLayout;
