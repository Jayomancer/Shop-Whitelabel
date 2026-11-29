import { useLocation } from 'react-router-dom';
import { MenuIcon } from './MenuIcon';

/** The navy page header with the accent edge, used by every screen. It carries the screen's menu icon. */
export function Banner({ title, children }: { title: string; children?: string }) {
  const { pathname } = useLocation();
  return (
    <header className="banner">
      <MenuIcon name={`/${pathname.split('/')[1]}`} size={26} />
      <div>
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
    </header>
  );
}
