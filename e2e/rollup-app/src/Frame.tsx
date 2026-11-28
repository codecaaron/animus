import type { ReactNode } from 'react';

export const Frame = ({ children }: { children?: ReactNode }) => (
  <section className="frame">{children}</section>
);
