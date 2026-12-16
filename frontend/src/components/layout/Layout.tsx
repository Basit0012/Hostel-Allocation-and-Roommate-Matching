import React from 'react';
import { AppShell } from './Navbar';
import { Footer } from './Footer';
import { SmoothScroll } from './SmoothScroll';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <AppShell>
      <SmoothScroll />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <Footer />
    </AppShell>
  );
};
