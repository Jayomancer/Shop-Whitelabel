/** The navy page header with the accent edge, used by every screen. */
export function Banner({ title, children }: { title: string; children?: string }) {
  return (
    <header className="banner">
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </header>
  );
}
