import { THERMAL_ROLL_PRESETS } from './src/media/rollPresets';

THERMAL_ROLL_PRESETS.forEach(p => {
  console.log(p.id, 'mediaType:', p.mediaType, 'hasGap:', Boolean(p.gapConfig), 'hasBlackMark:', Boolean(p.blackMarkConfig), 'hasCutter:', Boolean(p.cutterConfig));
});
