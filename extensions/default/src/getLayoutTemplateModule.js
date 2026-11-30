import React from 'react';
import ViewerLayout from './ViewerLayout';
import ResponsiveViewerLayout from './ViewerLayout/ResponsiveViewerLayout';
/*
- Define layout for the viewer in mode configuration.
- Pass in the viewport types that can populate the viewer.
- Init layout based on the displaySets and the objects.
*/

export default function ({ servicesManager, extensionManager, commandsManager, hotkeysManager }) {
  function ViewerLayoutWithServices(props) {
    return ViewerLayout({
      servicesManager,
      extensionManager,
      commandsManager,
      hotkeysManager,
      ...props,
    });
  }

  // Rendered as an element (not called as a function) because it switches
  // between two layouts with different hooks.
  function ResponsiveViewerLayoutWithServices(props) {
    return React.createElement(ResponsiveViewerLayout, {
      servicesManager,
      extensionManager,
      commandsManager,
      hotkeysManager,
      ...props,
    });
  }

  return [
    // Layout Template Definition
    // TODO: this is weird naming
    {
      name: 'viewerLayout',
      id: 'viewerLayout',
      component: ViewerLayoutWithServices,
    },
    // Desktop layout at >= 768px, mobile layout (bottom toolbar, panel drawers) below.
    {
      name: 'viewerLayoutResponsive',
      id: 'viewerLayoutResponsive',
      component: ResponsiveViewerLayoutWithServices,
    },
  ];
}
