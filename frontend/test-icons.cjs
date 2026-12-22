const icons = require('lucide-react');
const names = ['Sliders', 'Scissors', 'Layers', 'Radio', 'Check', 'X', 'Printer', 'Terminal', 'Maximize2', 'Info', 'Sparkles', 'Search', 'Trash2', 'Bookmark', 'RotateCw'];
names.forEach(n => {
  if (!icons[n]) {
    console.error('MISSING ICON:', n);
  } else {
    console.log('OK:', n);
  }
});
