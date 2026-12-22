import React from 'react';
import { renderToString } from 'react-dom/server';
import { RollMediaDialog } from './src/media/components/RollMediaDialog';
import { useCanvasStore } from './src/canvas/store/canvasStore';
import { getDefaultRollConfig } from './src/media/rollPresets';

const store = useCanvasStore.getState();

console.log('Rendering RollMediaDialog with isOpen=true and default rollConfig...');
try {
  const html = renderToString(
    React.createElement(RollMediaDialog, {
      isOpen: true,
      initialConfig: store.rollConfig,
      onClose: () => {},
      onApply: () => {},
    })
  );
  console.log('Render succeeded! HTML length:', html.length);
} catch (err) {
  console.error('RENDER CRASHED WITH ERROR:', err);
}

console.log('Testing with undefined initialConfig...');
try {
  const html2 = renderToString(
    React.createElement(RollMediaDialog, {
      isOpen: true,
      initialConfig: undefined,
      onClose: () => {},
      onApply: () => {},
    })
  );
  console.log('Render 2 succeeded! HTML length:', html2.length);
} catch (err) {
  console.error('RENDER 2 CRASHED WITH ERROR:', err);
}

console.log('Testing with continuous roll...');
try {
  const customContinuous = {
    ...getDefaultRollConfig(),
    mediaType: 'continuous',
    gapConfig: undefined as any,
  };
  const html3 = renderToString(
    React.createElement(RollMediaDialog, {
      isOpen: true,
      initialConfig: customContinuous,
      onClose: () => {},
      onApply: () => {},
    })
  );
  console.log('Render 3 succeeded! HTML length:', html3.length);
} catch (err) {
  console.error('RENDER 3 CRASHED WITH ERROR:', err);
}
