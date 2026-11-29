import type { ReactNode } from 'react';

interface Props {
  icon: string;
  title: string;
  subtitle?: string;
  children?: ReactNode;
}

export function Banner({ icon, title, subtitle, children }: Props) {
  return (
    <div className="banner">
      <span className="banner-icon" aria-hidden="true">{icon}</span>
      <div className="banner-text">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="banner-actions">{children}</div>}
    </div>
  );
}
