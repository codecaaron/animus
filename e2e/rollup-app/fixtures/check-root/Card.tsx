import { ds } from './ds';

export const Card = ds
  .styles({ color: 'ink', '--gap': 'var(--gap)' })
  .asElement('div');

export const App = () => <Card>card</Card>;
