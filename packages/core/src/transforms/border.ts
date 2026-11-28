import { createTransform } from './createTransform';

export const borderShorthand = createTransform('borderShorthand', (val) =>
  typeof val === 'number' ? `${val}px solid currentColor` : val
);
