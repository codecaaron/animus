import { ds } from './ds';
import { label } from './generated/labels';

export const Badge = ds.styles({ color: 'ink' }).asElement('span');

export const App = () => <Badge>{label}</Badge>;
