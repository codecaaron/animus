import { Link } from 'react-router-dom';

import { Logo, Mono, Scene, Stack } from '../components';

const logoSize = { _: 'md', md: 'xxl' } as const;

export default function Home() {
  return (
    <Scene py={0} minHeight="100vh">
      <Stack alignItems="center" gap={48}>
        <Logo logoSize={logoSize}>Animus</Logo>
        <Stack gap={16} alignItems="center">
          <Link to="/docs/examples" style={{ textDecoration: 'none' }}>
            <Mono fontSize={16} color="primary" fontWeight={500}>
              Examples
            </Mono>
          </Link>
          <a
            href="https://github.com/codecaaron/animus"
            style={{ textDecoration: 'none' }}
          >
            <Mono fontSize={14} color="text.muted">
              Source
            </Mono>
          </a>
        </Stack>
      </Stack>
    </Scene>
  );
}
