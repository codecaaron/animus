import { ds } from './ds';

export const Card = ds
  .styles({ color: '#171717', bg: 'paper' })
  .variant({
    prop: 'size',
    variants: { sm: { borderColor: '#0b5fff' }, lg: { borderColor: 'ink' } },
  })
  .states({ raised: { borderColor: 'ink' } })
  .system({ color: true })
  .asElement('div');

export const App = () => (
  <Card size="sm" raised bg="#f5f5f5">
    card
  </Card>
);
