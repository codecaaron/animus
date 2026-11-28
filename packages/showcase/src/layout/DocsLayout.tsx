import { Outlet } from 'react-router-dom';

import { compose } from '@animus-ui/react';

import { PageNav } from '../components/docs/PageNav';
import { PageToc } from '../components/docs/PageToc';
import { Sidebar } from '../components/docs/Sidebar';
import { ds } from '../ds';

// One tree only: a second tree would render <Outlet /> twice and duplicate
// the page content in the DOM.

const LayoutRoot = ds
  .styles({
    display: 'grid',
    gap: 32,
    px: 24,
    pb: 0,
    mx: 'auto',
    maxWidth: '1440px',
  })
  .variant({
    prop: 'collapse',
    defaultVariant: 'full',
    variants: {
      full: {
        gridTemplateColumns: {
          _: '1fr',
          sm: '{sizes.sidebarWidth} 1fr',
          md: '{sizes.sidebarWidth} 1fr {sizes.tocWidth}',
        },
      },
      content: { gridTemplateColumns: '{sizes.sidebarWidth} 1fr' },
      focused: { gridTemplateColumns: '1fr' },
    },
  })
  .asElement('div');

const LayoutSidebar = ds
  .styles({
    position: 'sticky',
    top: '{sizes.navHeight}',
    maxHeight: 'calc(100vh - {sizes.navHeight})',
    overflowY: 'auto',
    flexShrink: '0',
    '&::-webkit-scrollbar-thumb': {
      bg: 'transparent',
      transition: 'background-color 0.3s ease',
    },
    '&:hover::-webkit-scrollbar-thumb': { bg: 'scrollbar' },
  })
  .variant({
    prop: 'collapse',
    defaultVariant: 'full',
    variants: {
      full: { display: { _: 'none', sm: 'block' } },
      content: { display: 'block' },
      focused: { display: 'none' },
    },
  })
  .asElement('aside');

const LayoutContent = ds
  .styles({
    minWidth: '0',
    maxWidth: '100%',
    minHeight: 'calc(100vh - {sizes.navHeight})',
    overflow: 'hidden',
    pt: 48,
    pb: 48,
  })
  .variant({
    prop: 'collapse',
    defaultVariant: 'full',
    variants: {
      full: {},
      content: {},
      focused: { maxWidth: 'none', mx: 'auto' },
    },
  })
  .asElement('div');

const LayoutToc = ds
  .styles({
    position: 'sticky',
    top: '{sizes.navHeight}',
    maxHeight: 'calc(100vh - {sizes.navHeight})',
    overflowY: 'auto',
    '&::-webkit-scrollbar-thumb': {
      bg: 'transparent',
      transition: 'background-color 0.3s ease',
    },
    '&:hover::-webkit-scrollbar-thumb': { bg: 'scrollbar' },
  })
  .variant({
    prop: 'collapse',
    defaultVariant: 'full',
    variants: {
      full: { display: { _: 'none', md: 'block' } },
      content: { display: 'none' },
      focused: { display: 'none' },
    },
  })
  .asElement('aside');

const ContentWrapper = ds
  .styles({
    display: 'flex',
    flexDirection: 'column',
    gap: 0,
  })
  .asElement('div');

const Layout = compose(
  {
    Root: LayoutRoot,
    Sidebar: LayoutSidebar,
    Content: LayoutContent,
    Toc: LayoutToc,
  },
  { shared: { collapse: true } }
);

export function DocsLayout() {
  return (
    <Layout.Root collapse="full">
      <Layout.Sidebar>
        <Sidebar />
      </Layout.Sidebar>
      <Layout.Content>
        <ContentWrapper>
          <Outlet />
        </ContentWrapper>
        <PageNav />
      </Layout.Content>
      <Layout.Toc>
        <PageToc />
      </Layout.Toc>
    </Layout.Root>
  );
}
