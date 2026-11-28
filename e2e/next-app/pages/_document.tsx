import { AnimusFontPreloadLinks } from '@animus-ui/next-plugin/font-preloads';
import { Head, Html, Main, NextScript } from 'next/document';

import { appearanceBootstrap } from '../appearance-bootstrap';

export default function Document() {
  return (
    <Html lang="en" suppressHydrationWarning>
      <Head>
        <script
          data-animus-bootstrap=""
          dangerouslySetInnerHTML={{ __html: appearanceBootstrap.code }}
        />
        <AnimusFontPreloadLinks />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
