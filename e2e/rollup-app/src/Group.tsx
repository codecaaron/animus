import { GroupItem } from '@animus-ui/test-ds';

import { Frame } from './Frame';

export const GroupDemo = ({ active }: { active?: boolean }) => (
  <div>
    <div className="group" data-active="true">
      <GroupItem>active kit item</GroupItem>
    </div>
    <div data-active="false">
      <GroupItem>inactive kit item</GroupItem>
    </div>
    <Frame>
      <GroupItem>framed kit item</GroupItem>
    </Frame>
    <div data-active={active ? 'true' : 'false'}>
      <GroupItem>conditional kit item</GroupItem>
    </div>
  </div>
);
