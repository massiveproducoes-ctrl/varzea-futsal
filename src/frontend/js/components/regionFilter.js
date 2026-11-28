import { REGION_OPTIONS } from '../config.js';
import { el } from '../utils/dom.js';

export function createRegionFilter({ activeRegion = 'ALL', onChange } = {}) {
  const row = el('div', {
    className: 'chip-row',
    role: 'group',
    'aria-label': 'Filtro territorial',
  });

  for (const option of REGION_OPTIONS) {
    const isActive = option.value === activeRegion;
    const isMonoUf = option.value !== 'ALL' && option.value !== 'OTHER';

    const chip = el('button', {
      type: 'button',
      className: `chip ${isActive ? 'chip--active' : ''} ${isMonoUf ? 'mono' : ''}`.trim(),
      'aria-pressed': String(isActive),
      text: option.label,
      onClick: () => {
        if (typeof onChange === 'function') {
          onChange(option.value);
        }
      },
    });
    row.appendChild(chip);
  }

  return row;
}
