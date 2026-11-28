import { ds } from './ds';

export const Widget = ds
  .styles({
    padding: '8px',
    backgroundColor: '#8899aa',
  })
  .asElement('div');

export const WidgetApp = () => <Widget>parity</Widget>;
