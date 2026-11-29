import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import type { Brand } from '../lib/brand';
import { Thumb } from './Thumb';

export interface NavPage {
  path: string;
  label: string;
  icon: string;
  tint: string;
}

interface Props {
  brand: Brand;
  pages: NavPage[];
  onSignOut: () => void;
  children: ReactNode;
}

/** Floating sidebar on wide screens; top bar and bottom tabs on phones. */
export function Shell({ brand, pages, onSignOut, children }: Props) {
  const links = pages.map((p) => (
    <NavLink key={p.path} to={p.path} className="nav-link">
      <span className="nav-icon" style={{ background: p.tint }} aria-hidden="true">{p.icon}</span>
      <span>{p.label}</span>
    </NavLink>
  ));

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <Thumb src={brand.logoUrl} name={brand.shopName} />
          <div>
            <strong>{brand.shopName}</strong>
            <span className="eyebrow">{brand.tagline}</span>
          </div>
        </div>
        <div className="nav-section eyebrow">Workspace</div>
        <nav aria-label="Workspace">{links}</nav>
        <button className="signout" onClick={onSignOut}>Sign out</button>
      </aside>
      <header className="topbar">
        <div className="brand">
          <Thumb src={brand.logoUrl} name={brand.shopName} />
          <strong>{brand.shopName}</strong>
        </div>
        <button onClick={onSignOut}>Sign out</button>
      </header>
      <main className="page">{children}</main>
      <nav className="tabbar" aria-label="Main">{links}</nav>
    </div>
  );
}
